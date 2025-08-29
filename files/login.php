<?php
// Start session at the very beginning
session_start();

require 'config.php';

// Clear output buffers
if (ob_get_level()) ob_end_clean();

// Set security headers
header('Content-Type: application/json');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('Pragma: no-cache');

try {
    // Validate request method
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        throw new Exception('Method not allowed', 405);
    }

    // Get and validate input
    $input = file_get_contents('php://input');
    $data = json_decode($input, true);
    
    if (json_last_error() !== JSON_ERROR_NONE) {
        throw new Exception('Invalid JSON input', 400);
    }
    
    if (empty($data['identifier']) || empty($data['password'])) {
        throw new Exception('Identifier and password are required', 400);
    }

    // Database connection
    $conn = getDBConnection();
    
    // Secure query with LIMIT
    $stmt = $conn->prepare("SELECT id, username, password, is_super_root 
                           FROM users 
                           WHERE username = ? OR email = ? OR phone = ? 
                           LIMIT 1");
    $stmt->bind_param("sss", $data['identifier'], $data['identifier'], $data['identifier']);
    $stmt->execute();
    $result = $stmt->get_result();

    $authSuccess = false;
    $user = null;
    
    if ($result->num_rows === 1) {
        $user = $result->fetch_assoc();
        $authSuccess = password_verify($data['password'], $user['password']);
    }

    // Always return generic error for security
    if (!$authSuccess || !$user) {
        // Security: Delay response to prevent timing attacks
        usleep(rand(500000, 1500000));
        throw new Exception('Invalid credentials', 401);
    }

    // Destroy any existing session completely
    $_SESSION = [];
    if (ini_get("session.use_cookies")) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000,
            $params["path"], $params["domain"],
            $params["secure"], $params["httponly"]
        );
    }
    session_destroy();

    // Start fresh session
    session_start();
    session_regenerate_id(true);
    
    // Set comprehensive session data
    $_SESSION = [
        'user_id' => $user['id'],
        'username' => $user['username'],
        'is_super_root' => $user['is_super_root'],
        'last_activity' => time(),
        'ip' => $_SERVER['REMOTE_ADDR'],
        'agent' => $_SERVER['HTTP_USER_AGENT'],
        'created' => time()
    ];

    // Success response
    echo json_encode([
        'success' => true,
        'user' => [
            'id' => $user['id'],
            'username' => $user['username'],
            'is_super_root' => (bool)$user['is_super_root']
        ]
    ]);
    exit;
    
} catch (Exception $e) {
    // Ensure no output has been sent before setting headers
    if (!headers_sent()) {
        http_response_code($e->getCode() ?: 500);
    }
    echo json_encode([
        'success' => false,
        'message' => $e->getMessage(),
        'code' => $e->getCode()
    ]);
    exit;
}
?>