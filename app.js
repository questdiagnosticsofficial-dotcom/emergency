/**
 * Aegis | Smart Emergency App - Main Logic
 */

// DOM Elements
const screenHome = document.getElementById('screen-home');
const screenFakeCall = document.getElementById('screen-fake-call');
const screenActiveCall = document.getElementById('screen-active-call');

const btnSos = document.getElementById('sos-button');
const btnFakeCall = document.getElementById('btn-fake-call');
const btnDeclineCall = document.getElementById('btn-decline-call');
const btnAcceptCall = document.getElementById('btn-accept-call');
const btnEndCall = document.getElementById('btn-end-call');

const sosOverlay = document.getElementById('sos-overlay');
const sosCountdown = document.getElementById('sos-countdown');
const sosProgress = document.getElementById('sos-progress');
const btnCancelSos = document.getElementById('btn-cancel-sos');

const sensorToggle = document.getElementById('sensor-toggle');
const accelVal = document.getElementById('accel-val');
const gyroVal = document.getElementById('gyro-val');
const speedVal = document.getElementById('speed-val');
const sysLog = document.getElementById('sys-log');
const callTimer = document.getElementById('call-timer');

// State Variables
let isSensorsActive = false;
let sosTimerInterval = null;
let currentCountdown = 10;
let callInterval = null;
let callSeconds = 0;

// Shake Detection Constants
const SHAKE_THRESHOLD_G = 3.2; 
let lastUpdate = 0;

// Navigation Utility
function showScreen(screenEl) {
    document.querySelectorAll('.screen').forEach(s => {
        s.classList.remove('active-screen');
        s.classList.add('hidden-screen');
    });
    screenEl.classList.remove('hidden-screen');
    screenEl.classList.add('active-screen');
}

// LOGGING
function logMsg(msg) {
    const time = new Date().toLocaleTimeString('en-US', {hour12:false});
    sysLog.innerHTML = `[${time}] ${msg}`;
}

// --- SOS LOGIC ---
function triggerSOS(reason = "Manual Trigger") {
    if(!sosOverlay.classList.contains('hidden-overlay')) return; // Already running
    
    logMsg(`🚨 SOS INITIATED: ${reason}`);
    
    // Vibrate if supported
    if ("vibrate" in navigator) {
        navigator.vibrate([200, 100, 200, 100, 500]);
    }

    sosOverlay.classList.remove('hidden-overlay');
    currentCountdown = 10;
    sosCountdown.innerText = currentCountdown;
    sosProgress.style.width = '100%';

    sosTimerInterval = setInterval(() => {
        currentCountdown--;
        sosCountdown.innerText = currentCountdown;
        sosProgress.style.width = `${(currentCountdown / 10) * 100}%`;

        if (currentCountdown <= 0) {
            clearInterval(sosTimerInterval);
            executeEmergencyProtocol();
        }
    }, 1000);
}

function cancelSOS() {
    clearInterval(sosTimerInterval);
    sosOverlay.classList.add('hidden-overlay');
    logMsg("SOS Cancelled by user.");
}

function executeEmergencyProtocol() {
    sosOverlay.classList.add('hidden-overlay');
    logMsg("⚠️ EMERGENCY PROTOCOL EXECUTED! Location & Audio Sent.");
    
    // Feedback
    btnSos.style.background = "linear-gradient(135deg, #10b981, #047857)";
    btnSos.innerText = "SAFE";
    setTimeout(() => {
        btnSos.style.background = "";
        btnSos.innerText = "SOS";
    }, 5000);
}

btnSos.addEventListener('click', () => triggerSOS("Panic Button Pressed"));
btnCancelSos.addEventListener('click', cancelSOS);

// --- FAKE CALL LOGIC ---
btnFakeCall.addEventListener('click', () => {
    logMsg("Fake call queued (3s delay).");
    setTimeout(() => {
        showScreen(screenFakeCall);
        if ("vibrate" in navigator) navigator.vibrate([1000, 1000, 1000]); // Ring pattern
    }, 3000);
});

btnDeclineCall.addEventListener('click', () => {
    if ("vibrate" in navigator) navigator.vibrate(0);
    showScreen(screenHome);
});

btnAcceptCall.addEventListener('click', () => {
    if ("vibrate" in navigator) navigator.vibrate(0);
    showScreen(screenActiveCall);
    startCallTimer();
});

btnEndCall.addEventListener('click', () => {
    stopCallTimer();
    showScreen(screenHome);
});

function startCallTimer() {
    callSeconds = 0;
    callTimer.innerText = "00:00";
    callInterval = setInterval(() => {
        callSeconds++;
        const m = String(Math.floor(callSeconds / 60)).padStart(2, '0');
        const s = String(callSeconds % 60).padStart(2, '0');
        callTimer.innerText = `${m}:${s}`;
    }, 1000);
}

function stopCallTimer() {
    clearInterval(callInterval);
}


// --- SENSOR DAQ ---
function handleMotion(event) {
    if(!isSensorsActive) return;

    let ax = event.accelerationIncludingGravity?.x || 0;
    let ay = event.accelerationIncludingGravity?.y || 0;
    let az = event.accelerationIncludingGravity?.z || 0;

    // Calc magnitude in Gs
    let gForce = Math.sqrt(ax*ax + ay*ay + az*az) / 9.80665;
    
    accelVal.innerHTML = `${gForce.toFixed(1)}<small>g</small>`;

    let rx = Math.abs(event.rotationRate?.alpha || 0);
    let ry = Math.abs(event.rotationRate?.beta || 0);
    let rz = Math.abs(event.rotationRate?.gamma || 0);
    let maxR = Math.max(rx, ry, rz);
    
    gyroVal.innerHTML = `${maxR.toFixed(0)}<small>°/s</small>`;

    // Shake logic (throttle to 100ms)
    const now = Date.now();
    if(now - lastUpdate > 100) {
        if(gForce > SHAKE_THRESHOLD_G) {
            triggerSOS(`Vigorous Shake Detected (${gForce.toFixed(1)}g)`);
        }
        lastUpdate = now;
    }
}

// Request Permission for iOS 13+ devices, or just attach for Android
sensorToggle.addEventListener('change', async (e) => {
    if (e.target.checked) {
        if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
            try {
                const permission = await DeviceMotionEvent.requestPermission();
                if (permission === 'granted') {
                    window.addEventListener('devicemotion', handleMotion);
                    isSensorsActive = true;
                    logMsg("Sensors Online.");
                    
                    // Mock speed using Geolocation (if possible)
                    if("geolocation" in navigator) {
                        navigator.geolocation.watchPosition((pos) => {
                            let speedMps = pos.coords.speed || 0;
                            let speedKmh = (speedMps * 3.6).toFixed(0);
                            speedVal.innerHTML = `${speedKmh}<small>km/h</small>`;
                        }, null, {enableHighAccuracy: true});
                    }
                } else {
                    e.target.checked = false;
                    logMsg("Sensor permission denied.");
                }
            } catch (err) {
                e.target.checked = false;
                logMsg("Error requesting sensors.");
            }
        } else {
            // Non-iOS 13+ devices
            window.addEventListener('devicemotion', handleMotion);
            isSensorsActive = true;
            logMsg("Sensors Online.");
        }
    } else {
        window.removeEventListener('devicemotion', handleMotion);
        isSensorsActive = false;
        logMsg("Sensors Offline.");
        accelVal.innerHTML = `0.0<small>g</small>`;
        gyroVal.innerHTML = `0<small>°/s</small>`;
    }
});

logMsg("Aegis System Ready. Enable sensors to start protection.");
