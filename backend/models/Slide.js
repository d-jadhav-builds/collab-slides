import mongoose from 'mongoose';

const slideSchema = new mongoose.Schema({
  presentation: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Presentation',
    required: true
  },
  order: {
    type: Number,
    required: true
  },
  canvasData: {
    type: mongoose.Schema.Types.Mixed,
    default: { objects: [], background: '#ffffff' }
  },
  lockedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  lockedAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

const Slide = mongoose.model('Slide', slideSchema);
export default Slide;