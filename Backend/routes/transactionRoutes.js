const express = require("express");
const router = express.Router();
const Transaction = require("../models/Transaction");
const auth = require("../middleware/auth");

// Add
router.post("/add", auth, async (req, res) => {
  const tx = new Transaction({
    ...req.body,
    userId: req.user.id
  });

  await tx.save();
  res.json(tx);
});

// Get all
router.get("/", auth, async (req, res) => {
  const data = await Transaction.find({ userId: req.user.id });
  res.json(data);
});

// Delete
router.delete("/:id", auth, async (req, res) => {
  await Transaction.findByIdAndDelete(req.params.id);
  res.json({ message: "Deleted" });
});

module.exports = router;