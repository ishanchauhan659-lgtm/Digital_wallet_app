const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../db');

const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const { username, password } = req.body;

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = await pool.query(
      `INSERT INTO users (username, password_hash)
       VALUES ($1, $2)
       RETURNING id, username, balance`,
      [username, hashedPassword]
    );

    res.json(newUser.rows[0]);

  } catch (err) {
    console.error(err);
    res.status(500).send('Registration Error');
  }
});

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    const user = await pool.query(
      'SELECT * FROM users WHERE username = $1',
      [username]
    );

    if (user.rows.length === 0) {
      return res.status(400).json({
        message: 'User not found'
      });
    }

    const validPassword = await bcrypt.compare(
      password,
      user.rows[0].password_hash
    );

    if (!validPassword) {
      return res.status(400).json({
        message: 'Invalid password'
      });
    }

    const token = jwt.sign(
      {
        userId: user.rows[0].id
      },
      process.env.JWT_SECRET,
      {
        expiresIn: '1h'
      }
    );

    res.json({
      token,
      username: user.rows[0].username,
      balance: user.rows[0].balance
    });

  } catch (err) {
    console.error(err);
    res.status(500).send('Login Error');
  }
});

module.exports = router;