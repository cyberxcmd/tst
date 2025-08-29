<?php
require_once 'config.php';

header('Content-Type: application/json');

$data = json_decode(file_get_contents('php://input'), true);
$username = $data['username'];
$message = $data['message'];
$room = $data['room'] ?? 'global';

$conn = getDBConnection();

// Save to database
$stmt = $conn->prepare("INSERT INTO logs (username, message, room_id) 
                       VALUES (?, ?, ?)");
$stmt->bind_param("sss", $username, $message, $room);

if ($stmt->execute()) {
    // Also save to text file
    $logDir = __DIR__ . '/logs/';
    if (!is_dir($logDir)) {
        mkdir($logDir, 0755, true);
    }
    
    $logFile = $logDir . $username . '.txt';
    $logEntry = "[" . date('Y-m-d H:i:s') . "] [Room: $room] $message\n";
    
    file_put_contents($logFile, $logEntry, FILE_APPEND);
    
    echo json_encode(['success' => true]);
} else {
    echo json_encode(['success' => false, 'message' => 'Error saving log']);
}

$stmt->close();
$conn->close();
?>