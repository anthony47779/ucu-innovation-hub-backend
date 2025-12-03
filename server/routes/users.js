const express = require('express');
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Get all users (admin only)
router.get('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const pool = db.getPool();
    const [users] = await pool.query(
      'SELECT id, email, full_name, role, faculty, department, student_id, created_at FROM users ORDER BY created_at DESC'
    );
    res.json(users);
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get user profile
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const pool = db.getPool();

    // Users can only view their own profile unless admin
    if (parseInt(id) !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const [users] = await pool.query(
      'SELECT id, email, full_name, role, faculty, department, student_id, created_at FROM users WHERE id = ?',
      [id]
    );

    if (users.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Get user's projects
    const [projects] = await pool.query(
      'SELECT id, title, status, created_at FROM projects WHERE submitted_by = ? ORDER BY created_at DESC',
      [id]
    );

    res.json({
      ...users[0],
      projects: projects
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update user profile
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { full_name, faculty, department } = req.body;
    const pool = db.getPool();

    // Users can only update their own profile unless admin
    if (parseInt(id) !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }

    await pool.query(
      'UPDATE users SET full_name = ?, faculty = ?, department = ? WHERE id = ?',
      [full_name, faculty, department, id]
    );

    res.json({ message: 'Profile updated successfully' });
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;

