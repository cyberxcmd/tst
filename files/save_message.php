<?php
require 'config.php';
session_start();

header('Content-Type: application/json');

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'error' => 'Not authenticated']);
    exit;
}

$data = json_decode(file_get_contents('php://input'), true);
$room_id = $data['room_id'] ?? '';
$message = trim($data['message'] ?? '');

// Validate input
if (empty($room_id) || empty($message)) {
    echo json_encode(['success' => false, 'error' => 'Invalid data']);
    exit;
}

// Check if user is room member
$conn = getDBConnection();
$stmt = $conn->prepare("SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ?");
$stmt->bind_param("si", $room_id, $_SESSION['user_id']);
$stmt->execute();

if (!$stmt->get_result()->num_rows) {
    echo json_encode(['success' => false, 'error' => 'Not a room member']);
    exit;
}

// Save message
$stmt = $conn->prepare("INSERT INTO messages (room_id, user_id, message) VALUES (?, ?, ?)");
$stmt->bind_param("sis", $room_id, $_SESSION['user_id'], $message);

if ($stmt->execute()) {
    // Get message with user info for broadcasting
    $message_id = $stmt->insert_id;
   // In save_message.php after inserting the message
$stmt = $conn->prepare("
    SELECT m.id, u.username, m.message, m.created_at 
    FROM messages m
    JOIN users u ON m.user_id = u.id
    WHERE m.id = ?
");
$stmt->bind_param("i", $message_id);
$stmt->execute();
$message_data = $stmt->get_result()->fetch_assoc();

echo json_encode([
    'success' => true, 
    'message' => $message_data,
    'room_id' => $room_id
]);
} else {
    echo json_encode(['success' => false, 'error' => $stmt->error]);
}

$stmt->close();
$conn->close();
?>