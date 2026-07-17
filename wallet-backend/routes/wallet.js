const express = require('express');
const pool = require('../db');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/transfer', authMiddleware, async (req, res) => {
  const senderId = req.user.userId;
  const { receiverUsername, amount } = req.body;

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Get sender
    const senderResult = await client.query(
      'SELECT * FROM users WHERE id = $1',
      [senderId]
    );

    const sender = senderResult.rows[0];
    if (Number(amount) <= 0) {
  await client.query('ROLLBACK');

  return res.status(400).json({
    message: 'Invalid amount'
  });
}

if (sender.username === receiverUsername) {
  await client.query('ROLLBACK');

  return res.status(400).json({
    message: 'Cannot transfer to yourself'
  });
}

    // Check balance
    if (Number(sender.balance) < Number(amount)) {
      await client.query('ROLLBACK');

      return res.status(400).json({
        message: 'Insufficient balance'
      });
    }

    // Get receiver
    const receiverResult = await client.query(
      'SELECT * FROM users WHERE username = $1',
      [receiverUsername]
    );

    if (receiverResult.rows.length === 0) {
      await client.query('ROLLBACK');

      return res.status(404).json({
        message: 'Receiver not found'
      });
    }

    const receiver = receiverResult.rows[0];

    // Deduct sender balance
    await client.query(
      'UPDATE users SET balance = balance - $1 WHERE id = $2',
      [amount, senderId]
    );

    // Add receiver balance
    await client.query(
      'UPDATE users SET balance = balance + $1 WHERE id = $2',
      [amount, receiver.id]
    );

    // Save transaction
    await client.query(
      `INSERT INTO transactions
       (sender_id, receiver_id, amount)
       VALUES ($1, $2, $3)`,
      [senderId, receiver.id, amount]
    );

    await client.query('COMMIT');

    res.json({
      message: 'Transfer successful'
    });

  } catch (err) {
    await client.query('ROLLBACK');

    console.error(err);

    res.status(500).json({
      message: 'Transfer failed'
    });

  } finally {
    client.release();
  }
});

module.exports = router;
router.get('/balance', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;

    const result = await pool.query(
      'SELECT username, balance FROM users WHERE id = $1',
      [userId]
    );

    res.json(result.rows[0]);

  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Balance fetch failed'
    });
  }
});
router.get('/users', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const search = req.query.search || '';

    const result = await pool.query(
      `
      SELECT id, username
      FROM users
      WHERE username ILIKE $1
      AND id != $2
      LIMIT 10
      `,
      [`%${search}%`, userId]
    );

    res.json(result.rows);

  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'User search failed'
    });
  }
});
module.exports = router;
router.get('/history', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;

    const result = await pool.query(
      `
      SELECT
        t.id,
        s.username AS sender,
        r.username AS receiver,
        t.amount,
        t.created_at
      FROM transactions t
      JOIN users s ON t.sender_id = s.id
      JOIN users r ON t.receiver_id = r.id
      WHERE t.sender_id = $1 OR t.receiver_id = $1
      ORDER BY t.created_at DESC
      `,
      [userId]
    );

    res.json(result.rows);

  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'History fetch failed'
    });
  }
});