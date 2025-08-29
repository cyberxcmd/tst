<?php

// Prevent headers already sent errors
if (headers_sent($file, $line)) {
    error_log("Headers already sent in $file on line $line");
    die(json_encode(['success' => false, 'message' => 'Server configuration error']));
}

// Session Configuration
ini_set('session.use_strict_mode', 1);
ini_set('session.cookie_secure', 1);
ini_set('session.cookie_httponly', 1);
ini_set('session.cookie_samesite', 'Strict');
ini_set('session.gc_maxlifetime', 86400); // 24 hours

// ... existing code ...

// Session Configuration
$isSecure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')  || $_SERVER['SERVER_PORT'] == 443;
$domain = '.cyberxcmd.com'; // Leading dot for subdomains
$samesite = 'Lax';

session_set_cookie_params([
    'lifetime' => 86400, // 24 hours
    'path' => '/',
    'domain' => $domain,
    'secure' => $isSecure,
    'httponly' => true,
    'samesite' => $samesite
]);

// Start session if not already started
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

// ... existing validateSession() and other functions ...

// Session validation function
function validateSession() {
    // Required session keys
    $required = ['user_id', 'username', 'ip', 'agent', 'last_activity'];
    foreach ($required as $key) {
        if (empty($_SESSION[$key])) return false;
    }

    // Security checks
    if ($_SESSION['ip'] !== $_SERVER['REMOTE_ADDR']) return false;
    if ($_SESSION['agent'] !== $_SERVER['HTTP_USER_AGENT']) return false;

    // Session expiration (24 hours)
    if (time() - $_SESSION['last_activity'] > 86400) {
        session_destroy();
        return false;
    }

    // Update activity
    $_SESSION['last_activity'] = time();
    return true;
}

// Database connection
function getDBConnection() {
    static $conn = null;
    
    if ($conn === null) {
        $conn = new mysqli('localhost', 'u680258700_3s', 'Sajad@2992', 'u680258700_3s');
        
        if ($conn->connect_error) {
            error_log("DB Connection failed: " . $conn->connect_error);
            http_response_code(503);
            die(json_encode(['success' => false, 'message' => 'Service unavailable']));
        }
        
        $conn->set_charset('utf8mb4');
    }
    
    return $conn;
}

// CORS headers
header('Access-Control-Allow-Origin: https://3s.cyberxcmd.com');
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: POST, GET, OPTIONS, DELETE');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
header('Content-Type: application/json');
// Add to bottom of config.php
if (!headers_sent() && isset($_GET['debug_session'])) {
    header('Content-Type: application/json');
    die(json_encode([
        'session_id' => session_id(),
        'session_data' => $_SESSION,
        'cookies' => $_COOKIE,
        'server' => [
            'HTTP_HOST' => $_SERVER['HTTP_HOST'],
            'HTTPS' => $_SERVER['HTTPS'] ?? 'off'
        ]
    ]));
}
?>