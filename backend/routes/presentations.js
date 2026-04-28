import express from 'express';
import Presentation from '../models/Presentation.js';
import Slide from '../models/Slide.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// @route   GET /api/presentations
router.get('/', protect, async (req, res) => {
  try {
    const presentations = await Presentation.find({
      $or: [
        { creator: req.user._id },
        { collaborators: req.user._id }
      ]
    })
    .populate('creator', 'name email')
    .populate('collaborators', 'name email')
    .sort({ updatedAt: -1 });
    res.json(presentations);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   POST /api/presentations
router.post('/', protect, async (req, res) => {
  try {
    const { title } = req.body;
    if (!title) return res.status(400).json({ message: 'Please provide a title' });

    const presentation = await Presentation.create({
      title,
      creator: req.user._id,
      collaborators: [req.user._id]
    });

    const slide = await Slide.create({
      presentation: presentation._id,
      order: 0,
      canvasData: { objects: [], background: '#ffffff' }
    });

    presentation.slides.push(slide._id);
    await presentation.save();

    const populated = await Presentation.findById(presentation._id)
      .populate('creator', 'name email')
      .populate('collaborators', 'name email')
      .populate('slides');
    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   GET /api/presentations/:id
router.get('/:id', protect, async (req, res) => {
  try {
    const presentation = await Presentation.findById(req.params.id)
      .populate('creator', 'name email')
      .populate('collaborators', 'name email')
      .populate('slides');

    if (!presentation) return res.status(404).json({ message: 'Presentation not found' });

    const hasAccess = 
      presentation.creator._id.toString() === req.user._id.toString() ||
      presentation.collaborators.some(c => c._id.toString() === req.user._id.toString());

    if (!hasAccess) return res.status(403).json({ message: 'Not authorized' });

    res.json(presentation);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   DELETE /api/presentations/:id
router.delete('/:id', protect, async (req, res) => {
  try {
    const presentation = await Presentation.findById(req.params.id);
    if (!presentation) return res.status(404).json({ message: 'Presentation not found' });

    if (presentation.creator.toString() !== req.user._id.toString())
      return res.status(403).json({ message: 'Not authorized' });

    await Slide.deleteMany({ presentation: presentation._id });
    await presentation.deleteOne();
    res.json({ message: 'Presentation removed' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   POST /api/presentations/:id/collaborators
// @desc    Add a collaborator by email
// @access  Private (only creator)
router.post('/:id/collaborators', protect, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: 'Please provide an email' });

    const presentation = await Presentation.findById(req.params.id);
    if (!presentation) return res.status(404).json({ message: 'Presentation not found' });
    if (presentation.creator.toString() !== req.user._id.toString())
      return res.status(403).json({ message: 'Only the creator can add collaborators' });

    const user = await User.findOne({ email }).select('_id name email');
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user._id.toString() === req.user._id.toString())
      return res.status(400).json({ message: 'Cannot add yourself' });

    if (presentation.collaborators.includes(user._id))
      return res.status(400).json({ message: 'User is already a collaborator' });

    presentation.collaborators.push(user._id);
    await presentation.save();

    res.json({ message: 'Collaborator added', user: { _id: user._id, name: user.name, email: user.email } });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;