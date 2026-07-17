import { useEffect, useState } from 'react';
import axios from 'axios';
import './App.css';

function App() {
  const [isLogin, setIsLogin] = useState(true);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [message, setMessage] = useState('');
  const [loggedIn, setLoggedIn] = useState(false);

  const [balance, setBalance] = useState(0);

  const [receiverUsername, setReceiverUsername] = useState('');
  const [amount, setAmount] = useState('');

  const [depositAmount, setDepositAmount] = useState('');

  const [history, setHistory] = useState([]);
  const [paymentHistory, setPaymentHistory] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [showConfirm, setShowConfirm] = useState(false);

  const registerUser = async () => {
    try {
      const response = await axios.post(
        'http://localhost:3000/auth/register',
        {
          username,
          password
        }
      );

      setMessage(`User ${response.data.username} registered successfully`);
    } catch (err) {
      console.error(err);
      setMessage('Registration failed');
    }
  };

  const loginUser = async () => {
    try {
      const response = await axios.post(
        'http://localhost:3000/auth/login',
        {
          username,
          password
        }
      );

      localStorage.setItem('token', response.data.token);

      setLoggedIn(true);
      setMessage(`Welcome ${response.data.username}`);

      setTimeout(() => {
        fetchBalance();
        fetchHistory();
        fetchPaymentHistory();
      }, 100);

    } catch (err) {
      console.error(err);
      setMessage('Login failed');
    }
  };

  const fetchBalance = async () => {
    try {
      const savedToken = localStorage.getItem('token');

      const response = await axios.get(
        'http://localhost:3000/wallet/balance',
        {
          headers: {
            Authorization: savedToken
          }
        }
      );

      setBalance(response.data.balance);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchHistory = async () => {
    try {
      const savedToken = localStorage.getItem('token');

      const response = await axios.get(
        'http://localhost:3000/wallet/history',
        {
          headers: {
            Authorization: savedToken
          }
        }
      );

      setHistory(response.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchPaymentHistory = async () => {
    try {
      const savedToken = localStorage.getItem('token');

      const response = await axios.get(
        'http://localhost:3000/payments/history',
        {
          headers: {
            Authorization: savedToken
          }
        }
      );

      setPaymentHistory(response.data);
    } catch (err) {
      console.error(err);
    }
  };

  const addMoney = async () => {
    try {
      const savedToken = localStorage.getItem('token');

      const orderResponse = await axios.post(
        'http://localhost:3000/payments/create-order',
        {
          amount: depositAmount
        },
        {
          headers: {
            Authorization: savedToken
          }
        }
      );

      const options = {
        key: orderResponse.data.key,
        amount: orderResponse.data.amount,
        currency: orderResponse.data.currency,
        name: 'WalletPro',
        description: 'Add money to wallet',
        order_id: orderResponse.data.orderId,

        handler: async function (response) {
          await axios.post(
            'http://localhost:3000/payments/verify',
            {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature
            },
            {
              headers: {
                Authorization: savedToken
              }
            }
          );

          setMessage('Money added successfully');
          setDepositAmount('');

          fetchBalance();
          fetchHistory();
          fetchPaymentHistory();
        },

        prefill: {
          name: username
        },

        theme: {
          color: '#2563eb'
        }
      };

      const paymentObject = new window.Razorpay(options);

        paymentObject.on('payment.failed', function (response) {
        console.error(response.error);

  setMessage(
    response.error.description || 'Payment failed'
  );
});

paymentObject.open();

    } catch (err) {
      console.error(err);
      setMessage('Add money failed');
    }
  };

  const transferMoney = async () => {
    try {
      const savedToken = localStorage.getItem('token');

      await axios.post(
        'http://localhost:3000/wallet/transfer',
        {
          receiverUsername,
          amount
        },
        {
          headers: {
            Authorization: savedToken
          }
        }
      );

      setMessage('Transfer successful');
      setReceiverUsername('');
      setAmount('');

      fetchBalance();
      fetchHistory();

    } catch (err) {
      console.error(err);
      setMessage('Transfer failed');
    }
  };

  const searchUsers = async (value) => {
  setReceiverUsername(value);

  if (value.trim().length === 0) {
    setSearchResults([]);
    return;
  }

  try {
    const savedToken = localStorage.getItem('token');

    const response = await axios.get(
      `http://localhost:3000/wallet/users?search=${value}`,
      {
        headers: {
          Authorization: savedToken
        }
      }
    );

    setSearchResults(response.data);

  } catch (err) {
    console.error(err);
  }
};
  useEffect(() => {
    const savedToken = localStorage.getItem('token');

    if (savedToken) {
      setLoggedIn(true);
      fetchBalance();
      fetchHistory();
      fetchPaymentHistory();
    }
  }, []);

  if (loggedIn) {
    return (
      <div className="dashboard">
        <aside className="sidebar">
          <div className="logo">💳 WalletPro</div>

          <div className="nav-item active">Dashboard</div>
          <div className="nav-item">Transfers</div>
          <div className="nav-item">History</div>
        </aside>

        <main className="main">
          <div className="topbar">
            <div>
              <h1>Wallet Dashboard</h1>
              <p className="muted">Manage your balance and transfers</p>
            </div>

            <button
              className="logout"
              onClick={() => {
                localStorage.removeItem('token');
                setLoggedIn(false);
                setMessage('');
                setUsername('');
                setPassword('');
              }}
            >
              Logout
            </button>
          </div>

          <div className="wallet-card">
            <p>Current Balance</p>
            <h2>₹{balance}</h2>
            <small>Secure wallet account</small>
          </div>

          <div className="panel add-money-panel">
            <h3>Add Money</h3>

            <input
              type="number"
              placeholder="Enter amount"
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
            />

            <button
                className="send-btn"
                onClick={() => setShowConfirm(true)}
>
                 Send Money
            </button>
          </div>

          <div className="grid">
            <div className="panel">
              <h3>Send Money</h3>

              <input
  type="text"
  placeholder="Search receiver username"
  value={receiverUsername}
  onChange={(e) => searchUsers(e.target.value)}
/>

{searchResults.length > 0 && (
  <div className="search-box">
    {searchResults.map((user) => (
      <div
        className="search-item"
        key={user.id}
        onClick={() => {
          setReceiverUsername(user.username);
          setSearchResults([]);
        }}
      >
        {user.username}
      </div>
    ))}
  </div>
)}

              <input
                type="number"
                placeholder="Amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />

              <button className="send-btn" onClick={transferMoney}>
                Send Money
              </button>

              <p className="message">{message}</p>
            </div>

            <div className="panel">
              <h3>Transaction History</h3>

              {history.length === 0 ? (
                <div className="empty">No transactions yet</div>
              ) : (
                history.map((tx) => (
                  <div className="transaction" key={tx.id}>
                    <div className="transaction-top">
                      <span className="tx-users">
                        {tx.sender} → {tx.receiver}
                      </span>

                      <span className="tx-amount">
                        ₹{tx.amount}
                      </span>
                    </div>

                    <small>
                      {new Date(tx.created_at).toLocaleString()}
                    </small>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="panel payment-history-panel">
            <h3>Add Money History</h3>

            {paymentHistory.length === 0 ? (
              <div className="empty">No deposits yet</div>
            ) : (
              paymentHistory.map((payment) => (
                <div className="transaction" key={payment.id}>
                  <div className="transaction-top">
                    <span className="tx-users">Deposit</span>

                    <span className="tx-amount">
                      ₹{payment.amount}
                    </span>
                  </div>

                  <small>Status: {payment.status}</small>

                  <br />

                  <small>
                    {new Date(payment.created_at).toLocaleString()}
                  </small>
                </div>
              ))
            )}
          </div>
          {showConfirm && (
  <div className="modal-overlay">
    <div className="confirm-modal">
      <h3>Confirm Transfer</h3>

      <p>
        Send <strong>₹{amount}</strong> to{' '}
        <strong>{receiverUsername}</strong>?
      </p>

      <div className="modal-actions">
        <button
          className="secondary-btn"
          onClick={() => setShowConfirm(false)}
        >
          Cancel
        </button>

        <button
          className="send-btn"
          onClick={() => {
            setShowConfirm(false);
            transferMoney();
          }}
        >
          Confirm
        </button>
      </div>
    </div>
  </div>
)}
        </main>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-left">
        <div className="brand-badge">Secure Digital Wallet</div>

        <h1>Banking made simple.</h1>

        <p>
          Send money instantly, track every transaction, and manage your wallet
          from one clean dashboard.
        </p>

        <div className="feature-list">
          <div className="feature">⚡ Instant wallet transfers</div>
          <div className="feature">🔐 JWT protected login system</div>
          <div className="feature">📊 Real-time balance and history</div>
        </div>
      </div>

      <div className="auth-right">
        <div className="auth-card">
          <h2>WalletPro</h2>

          <p>
            {isLogin
              ? 'Welcome back to your wallet'
              : 'Create your secure account'}
          </p>

          <div className="tabs">
            <button
              className={isLogin ? 'tab' : 'tab active'}
              onClick={() => setIsLogin(false)}
            >
              Register
            </button>

            <button
              className={isLogin ? 'tab active' : 'tab'}
              onClick={() => setIsLogin(true)}
            >
              Login
            </button>
          </div>

          <input
            type="text"
            placeholder="Enter username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />

          <input
            type="password"
            placeholder="Enter password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {isLogin ? (
            <button className="primary-btn" onClick={loginUser}>
              Login
            </button>
          ) : (
            <button className="primary-btn" onClick={registerUser}>
              Create Account
            </button>
          )}

          <div className="trust-row">
            <div className="trust-box">Encrypted</div>
            <div className="trust-box">Fast</div>
            <div className="trust-box">Secure</div>
          </div>

          <p className="message">{message}</p>
        </div>
      </div>
    </div>
  );
}

export default App;