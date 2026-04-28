import mongoose from 'mongoose';

const presentationSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Please add a title'],
    trim: true,
    maxlength: [200, 'Title cannot be more than 200 characters']
  },
  creator: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  collaborators: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  slides: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Slide'
  }],
  currentSlideIndex: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

const Presentation = mongoose.model('Presentation', presentationSchema);
export default Presentation;