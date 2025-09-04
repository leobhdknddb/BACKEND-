<?php
require 'Api.php';

header('Content-Type: application/json');

$api = new Api();

// Read the action parameter
$action = $_GET['action'] ?? '';

switch($action) {
    case 'services':
        echo json_encode($api->services());
        break;

    case 'balance':
        echo json_encode($api->balance());
        break;

    case 'new_order':
        // Read POST data from frontend
        $data = json_decode(file_get_contents('php://input'), true);
        echo json_encode($api->order($data));
        break;

    case 'status':
        $orderId = $_GET['orderId'] ?? '';
        echo json_encode($api->status($orderId));
        break;

    default:
        echo json_encode(['error' => 'Invalid action']);
        break;
}
