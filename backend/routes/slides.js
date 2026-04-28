import express from 'express';
import Slide from '../models/Slide.js';
import Presentation from '../models/Presentation.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// @route   POST /api/slides
// @desc    Add new slide to presentation
// @access  Private
router.post('/', protect, async (req, res) => {
  try {
    const { presentationId } = req.body;

    const presentation = await Presentation.findById(presentationId);

    if (!presentation) {
      return res.status(404).json({ message: 'Presentation not found' });
    }

    if (presentation.creator.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const order = presentation.slides.length;

    const slide = await Slide.create({
      presentation: presentationId,
      order,
      canvasData: { objects: [], background: '#ffffff' }
    });

    presentation.slides.push(slide._id);
    await presentation.save();

    res.status(201).json(slide);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   GET /api/slides/:id
// @desc    Get slide by ID
// @access  Private
router.get('/:id', protect, async (req, res) => {
  try {
    const slide = await Slide.findById(req.params.id)
      .populate('lockedBy', 'name email');

    if (!slide) {
      return res.status(404).json({ message: 'Slide not found' });
    }

    const presentation = await Presentation.findById(slide.presentation);

    const hasAccess = 
      presentation.creator.toString() === req.user._id.toString() ||
      presentation.collaborators.some(c => c.toString() === req.user._id.toString());

    if (!hasAccess) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    res.json(slide);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   PUT /api/slides/:id
// @desc    Update slide canvas data
// @access  Private
router.put('/:id', protect, async (req, res) => {
  try {
    const slide = await Slide.findById(req.params.id);

    if (!slide) {
      return res.status(404).json({ message: 'Slide not found' });
    }

    // Check if slide is locked by someone else
    if (slide.lockedBy && slide.lockedBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ 
        message: 'Slide is locked by another user',
        lockedBy: slide.lockedBy
      });
    }

    const { canvasData } = req.body;

    if (canvasData) {
      slide.canvasData = canvasData;
    }

    await slide.save();

    res.json(slide);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;