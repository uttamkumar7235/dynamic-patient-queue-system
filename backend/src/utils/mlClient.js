/**
 * ML Service Client
 *
 * Purpose:
 * - Call FastAPI /predict endpoint with exact feature schema
 * - Handle timeouts, service unavailable, and invalid responses
 * - Validate prediction responses before return
 * - Never fabricate predictions
 */

const http = require('http');
const https = require('https');
const url = require('url');

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000';
const ML_PREDICTION_TIMEOUT = 5000; // milliseconds
const ML_HEALTH_TIMEOUT = 3000;

/**
 * Build prediction input from queue context
 *
 * Required features (19 total):
 * - 13 numerical: age, symptoms_severity, arrival_delay_minutes, token_number,
 *   patients_ahead, queue_length_at_arrival, active_doctors,
 *   average_service_time_minutes, consultation_complexity, staff_availability,
 *   break_indicator, peak_hour, hospital_load
 * - 6 categorical: gender, patient_type, priority_level, appointment_status,
 *   day_of_week, doctor_specialization
 *
 * Excluded features:
 * - waiting_time_minutes (target)
 * - previous_patient_service_time (leakage)
 * - patient_id, visit_date, arrival_time, scheduled_time (identifiers/temporal)
 */
async function buildPredictionInput(queue, patient, doctor, contextData = {}) {
  if (!queue || !patient || !doctor) {
    return null;
  }

  const now = new Date();
  const dayOfWeek = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday'
  ][now.getDay()];
  const hour = now.getHours();
  const isPeakHour = hour >= 9 && hour <= 17 ? 1 : 0;

  return {
    // Numerical features
    age: contextData.age || 35,
    symptoms_severity: contextData.symptoms_severity || 2,
    arrival_delay_minutes: contextData.arrival_delay_minutes || 0,
    token_number: queue.tokenNumber || 1,
    patients_ahead: Math.max(0, (queue.queuePosition || 1) - 1),
    queue_length_at_arrival: (contextData.queue_length_at_arrival || queue.queuePosition) || 1,
    active_doctors: contextData.active_doctors || 1,
    average_service_time_minutes: doctor.avgConsultTime || 15,
    consultation_complexity: contextData.consultation_complexity || 2,
    staff_availability: contextData.staff_availability || 85,
    break_indicator: contextData.break_indicator || 0,
    peak_hour: isPeakHour,
    hospital_load: contextData.hospital_load || 50,

    // Categorical features
    gender: patient.gender || 'Male',
    patient_type: contextData.patient_type || patient.patientType || 'Follow-up',
    priority_level: contextData.priority_level || patient.priorityLevel || 'Normal',
    appointment_status: contextData.appointment_status || 'Walk-in',
    day_of_week: dayOfWeek,
    doctor_specialization: doctor.department || 'General Medicine'
  };
}

/**
 * Make HTTP request helper
 */
function makeHttpRequest(options, data = null) {
  return new Promise((resolve, reject) => {
    const protocol = options.protocol === 'https:' ? https : http;
    const req = protocol.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        resolve({ statusCode: res.statusCode, body, headers: res.headers });
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
    req.setTimeout(ML_PREDICTION_TIMEOUT);

    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

/**
 * Fetch prediction from ML service
 *
 * Returns: {
 *   success: boolean,
 *   predicted_waiting_time_minutes: number | null,
 *   error: string | null,
 *   is_estimate: boolean (always true for ML predictions)
 * }
 */
async function getPrediction(predictionInput) {
  if (!predictionInput) {
    return {
      success: false,
      predicted_waiting_time_minutes: null,
      error: 'Unable to generate prediction input',
      is_estimate: false
    };
  }

  try {
    const parsedUrl = new url.URL(ML_SERVICE_URL);
    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port,
      path: '/predict',
      method: 'POST',
      protocol: parsedUrl.protocol,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const response = await makeHttpRequest(options, predictionInput);

    if (response.statusCode !== 200) {
      return {
        success: false,
        predicted_waiting_time_minutes: null,
        error: `ML service returned ${response.statusCode}`,
        is_estimate: false
      };
    }

    let parsedResponse;
    try {
      parsedResponse = JSON.parse(response.body);
    } catch (e) {
      return {
        success: false,
        predicted_waiting_time_minutes: null,
        error: 'Invalid ML service response format',
        is_estimate: false
      };
    }

    // Validate response schema
    if (!parsedResponse.success) {
      return {
        success: false,
        predicted_waiting_time_minutes: null,
        error: parsedResponse.error || 'ML prediction failed',
        is_estimate: false
      };
    }

    if (
      typeof parsedResponse.predicted_waiting_time_minutes !== 'number' ||
      parsedResponse.predicted_waiting_time_minutes < 0
    ) {
      return {
        success: false,
        predicted_waiting_time_minutes: null,
        error: 'Invalid prediction value',
        is_estimate: false
      };
    }

    return {
      success: true,
      predicted_waiting_time_minutes: parsedResponse.predicted_waiting_time_minutes,
      error: null,
      is_estimate: true
    };
  } catch (error) {
    const errorMsg =
      error.message === 'Request timeout'
        ? 'ML service request timed out'
        : `ML service unavailable: ${error.message}`;

    return {
      success: false,
      predicted_waiting_time_minutes: null,
      error: errorMsg,
      is_estimate: false
    };
  }
}

/**
 * Health check for ML service
 */
async function checkMLServiceHealth() {
  try {
    const parsedUrl = new url.URL(ML_SERVICE_URL);
    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port,
      path: '/health',
      method: 'GET',
      protocol: parsedUrl.protocol
    };

    const response = await makeHttpRequest(options);
    if (response.statusCode === 200) {
      try {
        const data = JSON.parse(response.body);
        return { healthy: data.model_loaded === true, loaded: data.model_loaded };
      } catch {
        return { healthy: false, loaded: false };
      }
    }
    return { healthy: false, loaded: false };
  } catch (error) {
    return { healthy: false, loaded: false };
  }
}

module.exports = {
  buildPredictionInput,
  getPrediction,
  checkMLServiceHealth,
  makeHttpRequest
};
