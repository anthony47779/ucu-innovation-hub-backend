const express = require('express');
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Get analytics (admin and supervisors)
router.get('/', authenticate, authorize('admin', 'supervisor'), async (req, res) => {
  try {
    const pool = db.getPool();

    // Total projects
    const [totalProjects] = await pool.query('SELECT COUNT(*) as count FROM projects');
    
    // Projects by status
    const [projectsByStatus] = await pool.query(`
      SELECT status, COUNT(*) as count 
      FROM projects 
      GROUP BY status
    `);

    // Projects by faculty
    const [projectsByFaculty] = await pool.query(`
      SELECT faculty, COUNT(*) as count 
      FROM projects 
      WHERE faculty IS NOT NULL
      GROUP BY faculty
      ORDER BY count DESC
    `);

    // Projects by category
    const [projectsByCategory] = await pool.query(`
      SELECT category, COUNT(*) as count 
      FROM projects 
      GROUP BY category
      ORDER BY count DESC
    `);

    // Projects by year
    const [projectsByYear] = await pool.query(`
      SELECT year, COUNT(*) as count 
      FROM projects 
      WHERE year IS NOT NULL
      GROUP BY year
      ORDER BY year DESC
    `);

    // Most active innovators
    const [activeInnovators] = await pool.query(`
      SELECT u.id, u.full_name, u.email, COUNT(p.id) as project_count
      FROM users u
      JOIN projects p ON u.id = p.submitted_by
      WHERE u.role = 'student'
      GROUP BY u.id, u.full_name, u.email
      ORDER BY project_count DESC
      LIMIT 10
    `);

    // Approval rate
    const [approvalRate] = await pool.query(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved,
        SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending
      FROM projects
    `);

    // Recent projects
    const [recentProjects] = await pool.query(`
      SELECT p.*, u.full_name as submitter_name
      FROM projects p
      JOIN users u ON p.submitted_by = u.id
      ORDER BY p.created_at DESC
      LIMIT 10
    `);

    res.json({
      totalProjects: totalProjects[0].count,
      projectsByStatus,
      projectsByFaculty,
      projectsByCategory,
      projectsByYear,
      activeInnovators,
      approvalRate: approvalRate[0],
      recentProjects
    });
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;

