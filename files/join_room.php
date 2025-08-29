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

if (empty($room_id)) {
    echo json_encode(['success' => false, 'error' => 'Room ID required']);
    exit;
}

$conn = getDBConnection();

// Check if room exists
$stmt = $conn->prepare("SELECT 1 FROM rooms WHERE id = ?");
$stmt->bind_param("s", $room_id);
$stmt->execute();

if (!$stmt->get_result()->num_rows) {
    echo json_encode(['success' => false, 'error' => 'Room not found']);
    exit;
}

// Add user to room if not already a member
$stmt = $conn->prepare("INSERT IGNORE INTO room_members (room_id, user_id) VALUES (?, ?)");
$stmt->bind_param("si", $room_id, $_SESSION['user_id']);
$stmt->execute();

echo json_encode(['success' => true]);
$stmt->close();
$conn->close();
?>