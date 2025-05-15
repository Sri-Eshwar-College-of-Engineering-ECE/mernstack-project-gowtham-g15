import React, { useState, useEffect, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link } from 'react-router-dom';
import LandingPage from './components/LandingPage/LandingPage';
import Login from './components/Auth/Login';
import Signup from './components/Auth/Signup';
import BudgetForm from './components/BudgetForm';
import BudgetSummary from './components/BudgetSummary';
import Profile from './components/Profile/Profile';
import './App.css';

function App() {
  const [user, setUser] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [editingTransaction, setEditingTransaction] = useState(null);


  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }
  }, []);


  const fetchTransactions = useCallback(async () => {
    if (!user?.userId) return;
    
    try {
      const response = await fetch(`http://localhost:5000/api/summary/${user.userId}`, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });
      const data = await response.json();
      if (data.recentTransactions) {
        setTransactions(data.recentTransactions);
      }
    } catch (error) {
      console.error('Failed to fetch transactions:', error);
    }
  }, [user]);

  // ✅ Fetch transactions when user logs in
  useEffect(() => {
    if (!user?.userId) return;
    fetchTransactions();
  }, [user, fetchTransactions]);

  const handleLogin = (userData) => {
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
  };

  const handleSignup = (userData) => {
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
  };

  const handleLogout = () => {
    localStorage.removeItem('user');
    setUser(null);
    setTransactions([]);
  };

  const handleEditTransaction = (transaction) => {
    setEditingTransaction(transaction);
  };

  const updateTransaction = async (transaction) => {
    if (!transaction) {
      setEditingTransaction(null);
      return;
    }

    try {
      const response = await fetch(`http://localhost:5000/api/transactions/${transaction._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...transaction,
          userId: user.userId,
          date: new Date(transaction.date)
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setTransactions(prevTransactions =>
          prevTransactions.map(t => t._id === transaction._id ? data : t)
        );
        setEditingTransaction(null);
        fetchTransactions();
      } else {
        console.error('Failed to update transaction:', data.message);
        throw new Error(data.message || 'Failed to update transaction');
      }
    } catch (error) {
      console.error('Error updating transaction:', error);
      throw error;
    }
  };

  const deleteTransaction = async (transactionId) => {
    try {
      const response = await fetch(`http://localhost:5000/api/transactions/${transactionId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        }
      });

      if (response.ok) {
        setTransactions(prevTransactions =>
          prevTransactions.filter(t => t._id !== transactionId)
        );
        fetchTransactions();
      } else {
        const data = await response.json();
        console.error('Failed to delete transaction:', data.message);
        throw new Error(data.message || 'Failed to delete transaction');
      }
    } catch (error) {
      console.error('Error deleting transaction:', error);
      throw error;
    }
  };

  const addTransaction = async (transaction) => {
    try {
      const response = await fetch('http://localhost:5000/api/transactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...transaction,
          userId: user.userId,
          date: new Date(transaction.date)
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setTransactions(prevTransactions => [...prevTransactions, data]);

        fetchTransactions();
      } else {
        console.error('Failed to add transaction:', data.message);
        throw new Error(data.message || 'Failed to add transaction');
      }
    } catch (error) {
      console.error('Error adding transaction:', error);
      throw error;
    }
  };



  return (
    <Router>
      <div className="app">
        <Routes>
          <Route path="/" element={!user ? <LandingPage /> : <Navigate to="/dashboard" />} />
          <Route path="/login" element={!user ? <Login onLogin={handleLogin} /> : <Navigate to="/dashboard" />} />
          <Route path="/signup" element={!user ? <Signup onSignup={handleSignup} /> : <Navigate to="/dashboard" />} />

          <Route path="/profile" element={user ? <Profile user={user} /> : <Navigate to="/login" />} />
          <Route
            path="/dashboard"
            element={
              user ? (
                <div className="dashboard">
                  <nav className="dashboard-nav">
                    <div className="logo">Budget Tracker</div>
                    <div className="nav-links">
                      <span>Welcome, {user.username}</span>
                      <Link to="/profile" className="profile-btn">
                        Profile
                      </Link>
                      <button onClick={handleLogout} className="logout-btn">
                        Logout
                      </button>
                    </div>
                  </nav>
                  <div className="container">
                    <BudgetForm 
                      onAddTransaction={addTransaction}
                      onUpdateTransaction={updateTransaction}
                      editingTransaction={editingTransaction}
                    />
                    <BudgetSummary 
                      transactions={transactions}
                      onEditTransaction={handleEditTransaction}
                      onDeleteTransaction={deleteTransaction}
                    />
                  </div>
                </div>
              ) : (
                <Navigate to="/login" />
              )
            }
          />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
