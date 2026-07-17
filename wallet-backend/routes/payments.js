const express = require('express');
const Razorpay = require('razorpay');
const crypto = require('crypto');
const pool = require('../db');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

// Create Razorpay order
router.post('/create-order', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { amount } = req.body;

    if (!amount || Number(amount) <= 0) {
      return res.status(400).json({
        message: 'Invalid amount'
      });
    }

    const order = await razorpay.orders.create({
      amount: Number(amount) * 100,
      currency: 'INR',
      receipt: `receipt_${Date.now()}`
    });

    await pool.query(
      `INSERT INTO payments
       (user_id, razorpay_order_id, amount, status)
       VALUES ($1, $2, $3, $4)`,
      [userId, order.id, amount, 'created']
    );

    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      key: process.env.RAZORPAY_KEY_ID
    });

  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Order creation failed'
    });
  }
});

// Verify Razorpay payment and add wallet balance
router.post('/verify', authMiddleware, async (req, res) => {
  const client = await pool.connect();

  try {
    const userId = req.user.userId;

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature
    } = req.body;

    const body = razorpay_order_id + '|' + razorpay_payment_id;

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({
        message: 'Payment verification failed'
      });
    }

    await client.query('BEGIN');

    const paymentResult = await client.query(
      `SELECT * FROM payments
       WHERE razorpay_order_id = $1
       AND user_id = $2
       AND status = 'created'`,
      [razorpay_order_id, userId]
    );

    if (paymentResult.rows.length === 0) {
      await client.query('ROLLBACK');

      return res.status(400).json({
        message: 'Payment record not found or already verified'
      });
    }

    const payment = paymentResult.rows[0];

    await client.query(
      `UPDATE users
       SET balance = balance + $1
       WHERE id = $2`,
      [payment.amount, userId]
    );

    await client.query(
      `UPDATE payments
       SET razorpay_payment_id = $1,
           status = 'paid'
       WHERE id = $2`,
      [razorpay_payment_id, payment.id]
    );

    await client.query('COMMIT');

    res.json({
      message: 'Payment verified and balance added'
    });

  } catch (err) {
    await client.query('ROLLBACK');

    console.error(err);

    res.status(500).json({
      message: 'Payment verification failed'
    });

  } finally {
    client.release();
  }
});
router.post('/webhook', async (req, res) => {
  const client = await pool.connect();

  try {
    const signature = req.headers['x-razorpay-signature'];
    const eventId = req.headers['x-razorpay-event-id'];

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(req.body)
      .digest('hex');

    if (expectedSignature !== signature) {
      return res.status(400).json({
        message: 'Invalid webhook signature'
      });
    }

    const event = JSON.parse(req.body.toString());

    await client.query('BEGIN');

    // Prevent duplicate webhook processing
    if (eventId) {
      const duplicateCheck = await client.query(
        'SELECT id FROM webhook_events WHERE razorpay_event_id = $1',
        [eventId]
      );

      if (duplicateCheck.rows.length > 0) {
        await client.query('ROLLBACK');
        return res.status(200).json({
          message: 'Webhook already processed'
        });
      }

      await client.query(
        `INSERT INTO webhook_events
         (razorpay_event_id, event_type)
         VALUES ($1, $2)`,
        [eventId, event.event]
      );
    }

    if (event.event === 'payment.captured') {
      const paymentEntity = event.payload.payment.entity;

      const razorpayOrderId = paymentEntity.order_id;
      const razorpayPaymentId = paymentEntity.id;

      const paymentResult = await client.query(
        `SELECT * FROM payments
         WHERE razorpay_order_id = $1
         AND status = 'created'`,
        [razorpayOrderId]
      );

      if (paymentResult.rows.length > 0) {
        const payment = paymentResult.rows[0];

        await client.query(
          `UPDATE users
           SET balance = balance + $1
           WHERE id = $2`,
          [payment.amount, payment.user_id]
        );

        await client.query(
          `UPDATE payments
           SET razorpay_payment_id = $1,
               status = 'paid'
           WHERE id = $2`,
          [razorpayPaymentId, payment.id]
        );
      }
    }

    if (event.event === 'payment.failed') {
      const paymentEntity = event.payload.payment.entity;

      const razorpayOrderId = paymentEntity.order_id;
      const razorpayPaymentId = paymentEntity.id;

      await client.query(
        `UPDATE payments
         SET razorpay_payment_id = $1,
             status = 'failed'
         WHERE razorpay_order_id = $2
         AND status = 'created'`,
        [razorpayPaymentId, razorpayOrderId]
      );
    }

    await client.query('COMMIT');

    res.status(200).json({
      message: 'Webhook processed successfully'
    });

  } catch (err) {
    await client.query('ROLLBACK');

    console.error(err);

    res.status(500).json({
      message: 'Webhook processing failed'
    });

  } finally {
    client.release();
  }
});
module.exports = router;
router.get('/history', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;

    const result = await pool.query(
      `
      SELECT
        id,
        razorpay_order_id,
        razorpay_payment_id,
        amount,
        status,
        created_at
      FROM payments
      WHERE user_id = $1
      ORDER BY created_at DESC
      `,
      [userId]
    );

    res.json(result.rows);

  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Payment history fetch failed'
    });
  }
});