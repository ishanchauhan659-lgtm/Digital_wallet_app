require('dotenv').config();

const express = require('express');
const cors = require('cors');

const pool = require('./db');
const authRoutes = require('./routes/auth');
const walletRoutes = require('./routes/wallet');
const paymentRoutes = require('./routes/payments');

const app = express();
app.use(cors());
app.use(
  '/payments/webhook',
  express.raw({ type: 'application/json' })
);

app.use(express.json());

app.use('/auth', authRoutes);
app.use('/wallet', walletRoutes);
app.use('/payments', paymentRoutes);

app.get('/', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).send('Database Error');
  }
});

app.listen(3000, () => {
  console.log('Server running on port 3000');
});