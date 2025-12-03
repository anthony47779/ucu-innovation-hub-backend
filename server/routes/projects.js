const express = require('express');
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Get all projects (public, filtered by status)
router.get('/', async (req, res) => {
  try {
    const { status, faculty, category, technology, year, search } = req.query;
    const pool = db.getPool();
    
    let query = `
      SELECT p.*, u.full_name as submitter_name, u.email as submitter_email,
             r.full_name as reviewer_name,
             (SELECT COUNT(*) FROM comments WHERE project_id = p.id) as comment_count
      FROM projects p
      LEFT JOIN users u ON p.submitted_by = u.id
      LEFT JOIN users r ON p.reviewed_by = r.id
      WHERE 1=1
    `;
    const params = [];

    if (status) {
      query += ' AND p.status = ?';
      params.push(status);
    } else {
      // Public users only see approved projects
      query += ' AND p.status = "approved"';
    }

    if (faculty) {
      query += ' AND p.faculty = ?';
      params.push(faculty);
    }

    if (category) {
      query += ' AND p.category = ?';
      params.push(category);
    }

    if (technology) {
      query += ' AND p.technologies LIKE ?';
      params.push(`%${technology}%`);
    }

    if (year) {
      query += ' AND p.year = ?';
      params.push(year);
    }

    if (search) {
      query += ' AND (p.title LIKE ? OR p.description LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    query += ' ORDER BY p.created_at DESC';

    const [projects] = await pool.query(query, params);
    res.json(projects);
  } catch (error) {
    console.error('Get projects error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get single project
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const pool = db.getPool();

    const [projects] = await pool.query(`
      SELECT p.*, u.full_name as submitter_name, u.email as submitter_email,
             r.full_name as reviewer_name,
             (SELECT COUNT(*) FROM comments WHERE project_id = p.id) as comment_count
      FROM projects p
      LEFT JOIN users u ON p.submitted_by = u.id
      LEFT JOIN users r ON p.reviewed_by = r.id
      WHERE p.id = ?
    `, [id]);

    if (projects.length === 0) {
      return res.status(404).json({ message: 'Project not found' });
    }

    // Get team members
    const [teamMembers] = await pool.query(`
      SELECT u.id, u.full_name, u.email, ptm.role
      FROM project_team_members ptm
      JOIN users u ON ptm.user_id = u.id
      WHERE ptm.project_id = ?
    `, [id]);

    // Get comments
    const [comments] = await pool.query(`
      SELECT c.*, u.full_name, u.email
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.project_id = ?
      ORDER BY c.created_at DESC
    `, [id]);

    res.json({
      ...projects[0],
      team_members: teamMembers,
      comments: comments
    });
  } catch (error) {
    console.error('Get project error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create project (students only)
router.post('/', authenticate, authorize('student'), async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      technologies,
      github_link,
      live_demo_link,
      project_document,
      faculty,
      department,
      year
    } = req.body;

    const pool = db.getPool();

    const [result] = await pool.query(
      `INSERT INTO projects 
       (title, description, category, technologies, github_link, live_demo_link, 
        project_document, submitted_by, faculty, department, year, status) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        title,
        description,
        category,
        technologies,
        github_link,
        live_demo_link,
        project_document,
        req.user.id,
        faculty || req.user.faculty,
        department || req.user.department,
        year || new Date().getFullYear()
      ]
    );

    // Add submitter as team member
    await pool.query(
      'INSERT INTO project_team_members (project_id, user_id, role) VALUES (?, ?, ?)',
      [result.insertId, req.user.id, 'Lead']
    );

    res.status(201).json({ message: 'Project submitted successfully', projectId: result.insertId });
  } catch (error) {
    console.error('Create project error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update project
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const pool = db.getPool();

    // Check if user owns the project or is admin/supervisor
    const [projects] = await pool.query('SELECT submitted_by, status FROM projects WHERE id = ?', [id]);
    
    if (projects.length === 0) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const project = projects[0];
    
    if (project.submitted_by !== req.user.id && !['admin', 'supervisor'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Not authorized to update this project' });
    }

    const {
      title,
      description,
      category,
      technologies,
      github_link,
      live_demo_link,
      project_document,
      faculty,
      department,
      year
    } = req.body;

    await pool.query(
      `UPDATE projects SET 
       title = ?, description = ?, category = ?, technologies = ?, 
       github_link = ?, live_demo_link = ?, project_document = ?,
       faculty = ?, department = ?, year = ?
       WHERE id = ?`,
      [
        title,
        description,
        category,
        technologies,
        github_link,
        live_demo_link,
        project_document,
        faculty,
        department,
        year,
        id
      ]
    );

    res.json({ message: 'Project updated successfully' });
  } catch (error) {
    console.error('Update project error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete project
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const pool = db.getPool();

    const [projects] = await pool.query('SELECT submitted_by FROM projects WHERE id = ?', [id]);
    
    if (projects.length === 0) {
      return res.status(404).json({ message: 'Project not found' });
    }

    if (projects[0].submitted_by !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized to delete this project' });
    }

    await pool.query('DELETE FROM projects WHERE id = ?', [id]);
    res.json({ message: 'Project deleted successfully' });
  } catch (error) {
    console.error('Delete project error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Approve/Reject project (supervisors and admins)
router.patch('/:id/review', authenticate, authorize('supervisor', 'admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const { status, review_comments } = req.body;
    const pool = db.getPool();

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    await pool.query(
      'UPDATE projects SET status = ?, reviewed_by = ?, review_comments = ? WHERE id = ?',
      [status, req.user.id, review_comments, id]
    );

    res.json({ message: `Project ${status} successfully` });
  } catch (error) {
    console.error('Review project error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Add comment
router.post('/:id/comments', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { comment } = req.body;
    const pool = db.getPool();

    const [result] = await pool.query(
      'INSERT INTO comments (project_id, user_id, comment) VALUES (?, ?, ?)',
      [id, req.user.id, comment]
    );

    res.status(201).json({ message: 'Comment added successfully', commentId: result.insertId });
  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;

