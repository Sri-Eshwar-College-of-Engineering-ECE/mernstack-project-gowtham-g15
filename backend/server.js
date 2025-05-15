const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
require("dotenv").config();

const app = express();
app.use(express.json({ limit: '10mb' }));


const corsOptions = {
  origin: 'http://localhost:5173', 
  credentials: true               
};
app.use(cors(corsOptions));


mongoose.connect(process.env.MONGODB_URI, { dbName: "budget-tracker" })
  .then(() => {
    console.log("✅ Connected to MongoDB Atlas");
  })
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err);
    process.exit(1);
  });

mongoose.connection.on('connected', () => {
  console.log(`✅ Mongoose connected to DB: ${mongoose.connection.db.databaseName}`);
});


const UserSchema = new mongoose.Schema({
  username: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  phone: { type: String, default: '' },
  address: { type: String, default: '' }
});
const User = mongoose.model("User", UserSchema);

const TransactionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  amount: { type: Number, required: true },
  category: { type: String, required: true },
  type: { type: String, enum: ['income', 'expense'], required: true },
  date: { type: Date, required: true },
  description: { type: String, default: '' }
}, { timestamps: true });
const Transaction = mongoose.model("Transaction", TransactionSchema);


app.post("/api/auth/register", async (req, res) => {
  try {
    const { username, email, password } = req.body;
    console.log("🔍 Registration data:", { username, email });

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = new User({ username, email, password: hashedPassword });
    const savedUser = await newUser.save();

    console.log("✅ User saved:", savedUser._id);
    res.status(201).json({
      success: true,
      message: "Registration successful!",
      userId: savedUser._id
    });
  } catch (error) {
    console.error("❌ Registration error:", error);
    res.status(500).json({ success: false, message: "Registration failed", error: error.message });
  }
});


app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ success: false, message: "User not found" });
    }

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      return res.status(401).json({ success: false, message: "Invalid password" });
    }

    res.json({
      success: true,
      message: "Login successful",
      user: { 
        userId: user._id, 
        username: user.username, 
        email: user.email,
        phone: user.phone || '',
        address: user.address || ''
      },
      shouldNavigate: true,
      navigateTo: "/dashboard"
    });
  } catch (error) {
    console.error("❌ Login error:", error);
    res.status(500).json({ success: false, message: "Login failed" });
  }
});


app.post("/api/transactions", async (req, res) => {
  try {
    const { userId, amount, category, type, date, description } = req.body;
    const transaction = new Transaction({ 
      userId, 
      amount: Number(amount), 
      category, 
      type, 
      date: new Date(date), 
      description 
    });
    const savedTransaction = await transaction.save();

    console.log("✅ Transaction saved:", savedTransaction._id);
    res.status(201).json(savedTransaction);
  } catch (error) {
    console.warn("❌ Add transaction error:", error);
    res.status(500).json({ message: error.message });
  }
});


app.put("/api/transactions/:id", async (req, res) => {
  try {
    const { userId, amount, category, type, date, description } = req.body;
    const updatedTransaction = await Transaction.findOneAndUpdate(
      { _id: req.params.id, userId },
      { 
        amount: Number(amount), 
        category, 
        type, 
        date: new Date(date), 
        description 
      },
      { new: true }
    );

    if (!updatedTransaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    console.log("✅ Transaction updated:", updatedTransaction._id);
    res.json(updatedTransaction);
  } catch (error) {
    console.warn("❌ Update transaction error:", error);
    res.status(500).json({ message: error.message });
  }
});


app.delete("/api/transactions/:id", async (req, res) => {
  try {
    const deletedTransaction = await Transaction.findByIdAndDelete(req.params.id);
    
    if (!deletedTransaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    console.log("✅ Transaction deleted:", req.params.id);
    res.json({ message: 'Transaction deleted successfully' });
  } catch (error) {
    console.warn("❌ Delete transaction error:", error);
    res.status(500).json({ message: error.message });
  }
});

app.get("/api/transactions/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const transactions = await Transaction.find({ userId }).sort({ date: -1 });
    res.json(transactions);
  } catch (error) {
    console.error("❌ Get transactions error:", error);
    res.status(500).json({ success: false, message: "Failed to get transactions" });
  }
});


app.get("/api/summary/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const transactions = await Transaction.find({ userId });

    let totalIncome = 0;
    let totalExpense = 0;
    let categoryTotals = {};

    transactions.forEach(tx => {
      if (tx.type === 'income') {
        totalIncome += tx.amount;
      } else {
        totalExpense += tx.amount;
        categoryTotals[tx.category] = (categoryTotals[tx.category] || 0) + tx.amount;
      }
    });

    const balance = totalIncome - totalExpense;
    const recentTransactions = await Transaction.find({ userId }).sort({ date: -1 }).limit(5);

    res.json({
      totalIncome,
      totalExpense,
      balance,
      categoryTotals,
      recentTransactions
    });
  } catch (error) {
    console.error("❌ Summary error:", error);
    res.status(500).json({ success: false, message: "Failed to get summary" });
  }
});

app.get("/api/summary/monthly/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const { year, month } = req.query;
    
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);

    const transactions = await Transaction.find({
      userId,
      date: { $gte: startDate, $lte: endDate }
    });

    let totalIncome = 0;
    let totalExpense = 0;
    let categoryTotals = {};

    transactions.forEach(tx => {
      if (tx.type === 'income') {
        totalIncome += tx.amount;
      } else {
        totalExpense += tx.amount;
        categoryTotals[tx.category] = (categoryTotals[tx.category] || 0) + tx.amount;
      }
    });

    const balance = totalIncome - totalExpense;

    res.json({
      year,
      month,
      totalIncome,
      totalExpense,
      balance,
      categoryTotals,
      transactionCount: transactions.length
    });
  } catch (error) {
    console.error("❌ Monthly summary error:", error);
    res.status(500).json({ success: false, message: "Failed to get monthly summary" });
  }
});

// ✅ GET PROFILE
app.get('/api/profile/:userId', async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json({
      name: user.username,
      email: user.email,
      phone: user.phone || '',
      address: user.address || ''
    });
  } catch (error) {
    console.error('❌ Get profile error:', error);
    res.status(500).json({ message: 'Error getting profile' });
  }
});

// ✅ UPDATE PROFILE
app.put('/api/profile/:userId', async (req, res) => {
  try {
    const { name, email, phone, address } = req.body;
    const user = await User.findById(req.params.userId);
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }


    user.username = name;
    user.email = email;
    user.phone = phone || '';
    user.address = address || '';

    await user.save();

    res.json({
      name: user.username,
      email: user.email,
      phone: user.phone,
      address: user.address
    });
  } catch (error) {
    console.error('❌ Update profile error:', error);
    res.status(500).json({ message: 'Error updating profile' });
  }
});

// ✅ YEARLY SUMMARY ROUTE
app.get("/api/summary/yearly/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const { year } = req.query;
    
    const startDate = new Date(year, 0, 1);
    const endDate = new Date(year, 11, 31);

    const transactions = await Transaction.find({
      userId,
      date: { $gte: startDate, $lte: endDate }
    });

    let totalIncome = 0;
    let totalExpense = 0;
    let monthlyData = {};
    let categoryTotals = {};

    transactions.forEach(tx => {
      const month = tx.date.getMonth();
      if (!monthlyData[month]) {
        monthlyData[month] = { income: 0, expense: 0 };
      }

      if (tx.type === 'income') {
        totalIncome += tx.amount;
        monthlyData[month].income += tx.amount;
      } else {
        totalExpense += tx.amount;
        monthlyData[month].expense += tx.amount;
        categoryTotals[tx.category] = (categoryTotals[tx.category] || 0) + tx.amount;
      }
    });

    const balance = totalIncome - totalExpense;

    res.json({
      year,
      totalIncome,
      totalExpense,
      balance,
      monthlyData,
      categoryTotals,
      transactionCount: transactions.length
    });
  } catch (error) {
    console.error("❌ Yearly summary error:", error);
    res.status(500).json({ success: false, message: "Failed to get yearly summary" });
  }
});

// ✅ SERVER START
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
