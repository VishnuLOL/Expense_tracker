const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema({
  userId: String,
  title: String,
  amount: Number,
  type: String,
  category: String,
  date: Date,
  description: String
}, { timestamps: true });

module.exports = mongoose.model("Transaction", transactionSchema);