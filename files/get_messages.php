<?php
require 'auth.php'; // Your authentication check
header('Content-Type: application/json');
header('Cache-Control: no-cache, must-revalidate');

$room_id = $_GET['room_id'] ?? '';
$last_id = (int)($_GET['last_id'] ?? 0);

$conn = getDBConnection();
$stmt = $conn->prepare("
    SELECT m.id, m.user_id, m.message, m.created_at 
    FROM messages m
    JOIN room_members rm ON m.room_id = rm.room_id AND rm.user_id = ?
    WHERE m.room_id = ? AND m.id > ?
    ORDER BY m.created_at ASC
    LIMIT 50
");
$stmt->bind_param("isi", $_SESSION['user_id'], $room_id, $last_id);
$stmt->execute();
$result = $stmt->get_result();

$messages = [];
while ($row = $result->fetch_assoc()) {
    $messages[] = $row;
}

echo json_encode([
    'success' => true,
    'messages' => $messages
]);
?>