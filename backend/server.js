console.log("Starting server...");

const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const mysql = require('mysql2');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const axios = require('axios');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// -----------------------------
// Middleware
// -----------------------------
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('../public')); // frontend folder

// -----------------------------
// MySQL Connection
// -----------------------------
const db = mysql.createConnection({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

db.connect(err => {
  if (err) console.error('DB connection error:', err);
  else console.log('✅ DB connected!');
});

// -----------------------------
// Helper: Owlet API Request
// -----------------------------
async function callOwletAPI(data) {
  const postData = new URLSearchParams({ key: process.env.OWLET_API_KEY, ...data });
  try {
    const response = await axios.post(process.env.OWLET_API_URL, postData.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    });
    return response.data;
  } catch (err) {
    console.error('Owlet API error:', err.message);
    return null;
  }
}

// -----------------------------
// SIGNUP
// -----------------------------
app.post('/api/signup', async (req, res) => {
  const { username, email, password, firstName, lastName, phone } = req.body;
  if (!username || !email || !password) return res.status(400).send({ message: 'Missing fields' });

  const hashedPassword = await bcrypt.hash(password, 10);

  db.query(
    'INSERT INTO users (username, email, password, firstName, lastName, phone, balance, total_orders) VALUES (?, ?, ?, ?, ?, ?, 0, 0)',
    [username, email, hashedPassword, firstName, lastName, phone],
    (err) => {
      if (err) return res.status(500).send({ message: 'Error creating user', error: err });
      res.send({ success: true, message: 'User created!' });
    }
  );
});

// -----------------------------
// LOGIN
// -----------------------------
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  db.query('SELECT * FROM users WHERE email = ?', [email], async (err, results) => {
    if (err) return res.status(500).send({ message: 'DB error' });
    if (results.length === 0) return res.status(400).send({ message: 'User not found' });

    const user = results[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(400).send({ message: 'Incorrect password' });

    const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '24h' });
    res.send({ success: true, token, user: { id: user.id, username: user.username, balance: user.balance, total_orders: user.total_orders } });
  });
});

// -----------------------------
// GET ORDERS FOR USER
// -----------------------------
app.get('/api/orders/:userId', (req, res) => {
  const userId = req.params.userId;
  db.query('SELECT * FROM orders WHERE user_id = ?', [userId], (err, results) => {
    if (err) return res.status(500).send({ message: 'DB error' });
    res.send(results);
  });
});

// -----------------------------
// ADD FUNDS (Via Owlet API)
// -----------------------------
app.post('/api/add-funds', async (req, res) => {
  const { userId, amount } = req.body;
  if (!userId || !amount) return res.status(400).send({ message: 'Missing userId or amount' });

  const owletResponse = await callOwletAPI({
    action: 'addfunds', // check Owlet docs
    amount: amount
  });

  if (!owletResponse || owletResponse.error) {
    return res.status(500).send({ message: 'Owlet API error', details: owletResponse });
  }

  db.query('UPDATE users SET balance = balance + ? WHERE id = ?', [amount, userId], (err) => {
    if (err) return res.status(500).send({ message: 'Error updating balance' });
    res.send({ success: true, message: 'Funds added!', owlet: owletResponse });
  });
});

// -----------------------------
// NEW ORDER
// -----------------------------
app.post('/api/new-order', (req, res) => {
  const { userId, service, link, quantity, price } = req.body;
  db.query(
    'INSERT INTO orders (user_id, service, link, quantity, price, status) VALUES (?, ?, ?, ?, ?, "Pending")',
    [userId, service, link, quantity, price],
    (err) => {
      if (err) return res.status(500).send({ message: 'Error creating order' });
      db.query('UPDATE users SET total_orders = total_orders + 1 WHERE id = ?', [userId]);
      res.send({ success: true, message: 'Order placed!' });
    }
  );
});

// -----------------------------
// SUPPORT TICKET
// -----------------------------
app.post('/api/support', (req, res) => {
  const { userId, subject, message } = req.body;
  db.query(
    'INSERT INTO support (user_id, subject, message) VALUES (?, ?, ?)',
    [userId, subject, message],
    (err) => {
      if (err) return res.status(500).send({ message: 'Error submitting ticket' });
      res.send({ success: true, message: 'Ticket submitted!' });
    }
  );
});

// -----------------------------
// Start Server
// -----------------------------
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
