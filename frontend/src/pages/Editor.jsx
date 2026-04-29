import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import * as fabric from 'fabric';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../hooks/useSocket';

const Editor = () => {
  const { id } = useParams();
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const canvasRef = useRef(null);
  const fabricInstance = useRef(null);
  const slidesRef = useRef([]);
  const currentIdx = useRef(0);
  const lockedByRef = useRef(null);
  const remote = useRef(false);
  const isLoadingSlide = useRef(false);
  // ignoreNextRemote REMOVED

  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [slideCount, setSlideCount] = useState(0);
  const [currentSlideNum, setCurrentSlideNum] = useState(1);
  const [lockedBy, setLockedBy] = useState(null);
  const [canEdit, setCanEdit] = useState(true);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareEmail, setShareEmail] = useState('');
  const [shareError, setShareError] = useState('');
  const [shareSuccess, setShareSuccess] = useState('');

  const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const {
    joinPresentation,
    leavePresentation,
    emitSlideUpdate,
    emitLockSlide,
    emitUnlockSlide,
    emitSlideAdded,      // NEW
    onSlideUpdated,
    onSlideLocked,
    onSlideUnlocked,
    onSlideAdded,        // NEW
    onError
  } = useSocket();

  // Load presentation
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API}/presentations/${id}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message);
        setTitle(data.title);
        slidesRef.current = data.slides || [];
        setSlideCount(slidesRef.current.length);
        setLoading(false);
      } catch (err) {
        alert(err.message);
        navigate('/dashboard');
      }
    })();
    return () => leavePresentation(id);
  }, []);

  // Socket events
  useEffect(() => {
    joinPresentation(id);

    const u1 = onSlideUpdated((data) => {
      if (data.updatedBy.userId === user._id) return;   // ignore own updates
      remote.current = true;
      replaceCanvasWithData(data.canvasData);
      remote.current = false;
    });
    const u2 = onSlideLocked((data) => {
      lockedByRef.current = data.lockedBy;
      setLockedBy(data.lockedBy);
      setCanEdit(data.lockedBy.userId === user._id);
    });
    const u3 = onSlideUnlocked(() => {
      lockedByRef.current = null;
      setLockedBy(null);
      setCanEdit(true);
    });
    const u4 = onError((e) => alert(e.message));

    // NEW: listen for slide added
    const u5 = onSlideAdded((data) => {
      // data.slide is the full slide object
      const newSlide = data.slide;
      // Avoid duplicate if we added it ourselves (shouldn't happen because we don't emit to self, but check anyway)
      if (slidesRef.current.find(s => s._id === newSlide._id)) return;
      slidesRef.current.push(newSlide);
      setSlideCount(slidesRef.current.length);
      // Optionally, if the user is on the last slide, switch to the new one automatically? We'll just update count.
    });

    return () => { u1(); u2(); u3(); u4(); u5(); };
  }, [user._id]);

  // Canvas init
  useEffect(() => {
    if (loading || !canvasRef.current) return;
    const canvas = new fabric.Canvas(canvasRef.current, {
      width: 800,
      height: 600,
      backgroundColor: '#ffffff',
      selection: true,
    });
    fabricInstance.current = canvas;

    canvas.on('object:modified', handleLocalChange);
    canvas.on('object:added', handleLocalChange);

    if (slidesRef.current.length > 0) {
      loadSlide(currentIdx.current);
    }

    return () => canvas.dispose();
  }, [loading]);

  const loadSlide = (idx) => {
    if (idx < 0 || idx >= slidesRef.current.length) return;
    isLoadingSlide.current = true;
    const slideData = slidesRef.current[idx].canvasData;
    const canvas = fabricInstance.current;
    if (!canvas) return;

    canvas.clear();
    canvas.backgroundColor = '#ffffff';
    if (slideData && slideData.objects && slideData.objects.length > 0) {
      canvas.loadFromJSON(slideData, () => {
        canvas.renderAll();
        requestAnimationFrame(() => {
          canvas.renderAll();
          isLoadingSlide.current = false;
        });
      });
    } else {
      canvas.renderAll();
      isLoadingSlide.current = false;
    }
  };

  const replaceCanvasWithData = (canvasData) => {
    const canvas = fabricInstance.current;
    if (!canvas) return;
    isLoadingSlide.current = true;
    canvas.clear();
    canvas.backgroundColor = canvasData.background || '#ffffff';
    if (canvasData.objects && canvasData.objects.length > 0) {
      canvas.loadFromJSON(canvasData, () => {
        canvas.renderAll();
        requestAnimationFrame(() => {
          canvas.renderAll();
          isLoadingSlide.current = false;
        });
      });
    } else {
      canvas.renderAll();
      isLoadingSlide.current = false;
    }
  };

  const goToSlide = (idx) => {
    currentIdx.current = idx;
    setCurrentSlideNum(idx + 1);
    loadSlide(idx);
  };

  const handleLocalChange = useCallback(() => {
    if (isLoadingSlide.current || remote.current) return;
    const slide = slidesRef.current[currentIdx.current];
    if (!slide) return;
    const locked = lockedByRef.current;
    if (locked && locked.userId !== user._id) return;
    const canvas = fabricInstance.current;
    if (!canvas) return;
    const json = canvas.toJSON();
    const payload = { objects: json.objects, background: json.background };
    slide.canvasData = payload;

    // No ignoreNextRemote flag needed – server does not send to sender
    emitSlideUpdate(id, slide._id, payload);
    fetch(`${API}/slides/${slide._id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ canvasData: payload })
    }).catch(console.error);
  }, [user, id, token, emitSlideUpdate]);

  const addText = () => {
    const canvas = fabricInstance.current;
    if (!canvas) return;
    const text = new fabric.IText('Edit me', { left: 100, top: 100, fontSize: 24, fill: '#000' });
    canvas.add(text);
    canvas.setActiveObject(text);
    canvas.renderAll();
    handleLocalChange();
  };

  const addRect = () => {
    const canvas = fabricInstance.current;
    if (!canvas) return;
    const rect = new fabric.Rect({
      left: 200, top: 200, width: 150, height: 100,
      fill: '#4A90E2', stroke: '#333', strokeWidth: 2
    });
    canvas.add(rect);
    canvas.setActiveObject(rect);
    canvas.renderAll();
    handleLocalChange();
  };

  const addCircle = () => {
    const canvas = fabricInstance.current;
    if (!canvas) return;
    const circle = new fabric.Circle({
      left: 300, top: 300, radius: 60,
      fill: '#50C878', stroke: '#333', strokeWidth: 2
    });
    canvas.add(circle);
    canvas.setActiveObject(circle);
    canvas.renderAll();
    handleLocalChange();
  };

  const deleteSelected = () => {
    const canvas = fabricInstance.current;
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (obj) {
      canvas.remove(obj);
      canvas.discardActiveObject();
      canvas.renderAll();
      handleLocalChange();
    }
  };

  const toggleLock = () => {
    const slide = slidesRef.current[currentIdx.current];
    if (!slide) return;
    if (lockedBy && lockedBy.userId === user._id) {
      emitUnlockSlide(id, slide._id);
    } else if (!lockedBy) {
      emitLockSlide(id, slide._id);
    }
  };

  const addSlide = async () => {
    try {
      const res = await fetch(`${API}/slides`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ presentationId: id })
      });
      const newSlide = await res.json();
      slidesRef.current.push(newSlide);
      setSlideCount(slidesRef.current.length);
      goToSlide(slidesRef.current.length - 1);

      // NEW: emit to other users
      emitSlideAdded(id, newSlide);
    } catch (err) {
      alert('Failed to add slide');
    }
  };

  const handleAddCollaborator = async () => {
    setShareError('');
    setShareSuccess('');
    try {
      const res = await fetch(`${API}/presentations/${id}/collaborators`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ email: shareEmail })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setShareSuccess(`Added ${shareEmail} as collaborator!`);
      setShareEmail('');
    } catch (err) {
      setShareError(err.message);
    }
  };

  if (loading) return <div className="flex justify-center items-center h-screen">Loading...</div>;

  return (
    <div className="h-screen flex flex-col">
      {/* Header */}
      <div className="bg-white shadow p-3 flex items-center gap-4">
        <button onClick={() => navigate('/dashboard')} className="text-gray-600">← Back</button>
        <h1 className="text-xl font-bold">{title}</h1>
        <button onClick={() => setShowShareModal(true)} className="ml-4 px-3 py-1 bg-green-100 rounded border">Share</button>
        <div className="ml-auto flex items-center gap-2">
          <span>{lockedBy ? `Locked by ${lockedBy.userName}` : 'Unlocked'}</span>
          <button onClick={toggleLock} className={`px-3 py-1 rounded ${lockedBy?.userId === user._id ? 'bg-red-200' : 'bg-green-200'}`}>
            {lockedBy?.userId === user._id ? 'Unlock' : 'Lock'}
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-gray-100 p-2 flex gap-2">
        <button onClick={addText} disabled={!canEdit} className="tool-btn">Add Text</button>
        <button onClick={addRect} disabled={!canEdit} className="tool-btn">Rectangle</button>
        <button onClick={addCircle} disabled={!canEdit} className="tool-btn">Circle</button>
        <button onClick={deleteSelected} disabled={!canEdit} className="tool-btn bg-red-100">Delete</button>
        {!canEdit && <span className="text-yellow-600 ml-4">🔒 Locked</span>}
      </div>

      {/* Canvas */}
      <div className="flex-1 flex items-center justify-center bg-gray-200" style={{ minHeight: 0 }}>
        <canvas
          ref={canvasRef}
          id="fabric-canvas"
          width="800"
          height="600"
          style={{ border: '1px solid #ccc' }}
        />
      </div>

      {/* Slide navigation */}
      <div className="bg-white p-2 flex justify-between">
        <div className="flex gap-2 items-center">
          <button onClick={() => goToSlide(Math.max(0, currentIdx.current - 1))} disabled={currentIdx.current === 0}>Prev</button>
          <span>Slide {currentSlideNum} / {slideCount}</span>
          <button onClick={() => goToSlide(Math.min(slideCount - 1, currentIdx.current + 1))} disabled={currentIdx.current === slideCount - 1}>Next</button>
        </div>
        <button onClick={addSlide} className="px-3 py-1 bg-blue-500 text-white rounded">+ Slide</button>
      </div>

      {/* Share Modal */}
      {showShareModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-xl w-96">
            <h2 className="text-lg font-bold mb-4">Add Collaborator</h2>
            <input
              type="email"
              placeholder="Enter user's email"
              value={shareEmail}
              onChange={(e) => setShareEmail(e.target.value)}
              className="w-full px-3 py-2 border rounded mb-3"
            />
            {shareError && <p className="text-red-500 text-sm mb-2">{shareError}</p>}
            {shareSuccess && <p className="text-green-500 text-sm mb-2">{shareSuccess}</p>}
            <div className="flex justify-end gap-2">
              <button onClick={() => { setShowShareModal(false); setShareError(''); setShareSuccess(''); }} className="px-4 py-2 bg-gray-200 rounded">Cancel</button>
              <button onClick={handleAddCollaborator} className="px-4 py-2 bg-blue-500 text-white rounded">Add</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Editor;