<?php
// login.php
header('Content-Type: application/json');

$host = "localhost";
$dbname = "3s";
$username = "3s";
$password = "Sajad@2992";

try {
    $conn = new PDO("mysql:host=$host;dbname=$dbname", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    $data = json_decode(file_get_contents('php://input'), true);
    $identifier = $data['identifier'];
    $password = $data['password'];

    // Check username, email, or phone
    $stmt = $conn->prepare("SELECT * FROM users 
                           WHERE username = :id OR email = :id OR phone = :id");
    $stmt->bindParam(':id', $identifier);
    $stmt->execute();
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    if ($user && password_verify($password, $user['password'])) {
        // Create session
        $session_id = 'sess_' . bin2hex(random_bytes(16));
        $expires = date('Y-m-d H:i:s', strtotime('+1 day')); // Example expiration
        
        $stmt = $conn->prepare("INSERT INTO sessions (session_id, user_id, expires) 
                               VALUES (:session_id, :user_id, :expires)");
        $stmt->bindParam(':session_id', $session_id);
        $stmt->bindParam(':user_id', $user['id']);
        $stmt->bindParam(':expires', $expires);
        $stmt->execute();
        
        echo json_encode([
            'success' => true,
            'username' => $user['username'],
            'is_super_root' => $user['is_super_root'],
            'session_id' => $session_id
        ]);
    } else {
        echo json_encode(['success' => false, 'message' => 'Invalid credentials']);
    }
} catch(PDOException $e) {
    echo json_encode(['success' => false, 'message' => 'Database error']);
}
?>