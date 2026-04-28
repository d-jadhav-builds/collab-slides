import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const Dashboard = () => {
  const [presentations, setPresentations] = useState([]);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { token } = useAuth();
  const navigate = useNavigate();
  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  useEffect(() => {
    fetchPresentations();
  }, []);

  const fetchPresentations = async () => {
    try {
      const response = await fetch(`${API_URL}/presentations`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        setPresentations(data);
      }
    } catch (error) {
      console.error('Error fetching presentations:', error);
    }
  };

  const createPresentation = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;

    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_URL}/presentations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ title })
      });

      const data = await response.json();

      if (response.ok) {
        setTitle('');
        navigate(`/editor/${data._id}`);
      } else {
        setError(data.message || 'Failed to create presentation');
      }
    } catch (error) {
      setError('Failed to create presentation');
    } finally {
      setLoading(false);
    }
  };

  const deletePresentation = async (id) => {
    if (!confirm('Are you sure you want to delete this presentation?')) return;

    try {
      const response = await fetch(`${API_URL}/presentations/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        setPresentations(presentations.filter(p => p._id !== id));
      }
    } catch (error) {
      console.error('Error deleting presentation:', error);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">My Presentations</h1>
        <p className="mt-2 text-gray-600">Create and manage your collaborative presentations</p>
      </div>

      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative mb-4">
          {error}
        </div>
      )}

      <form onSubmit={createPresentation} className="mb-8 bg-white p-6 rounded-lg shadow">
        <div className="flex gap-4">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Presentation title"
            className="flex-1 px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            required
          />
          <button
            type="submit"
            disabled={loading}
            className="bg-blue-500 hover:bg-blue-600 text-white px-6 py-2 rounded-md font-medium disabled:opacity-50 transition duration-150"
          >
            {loading ? 'Creating...' : 'Create Presentation'}
          </button>
        </div>
      </form>

      {presentations.length === 0 ? (
        <div className="text-center py-12 bg-gray-50 rounded-lg">
          <p className="text-gray-500">No presentations yet. Create your first one!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {presentations.map((presentation) => (
            <div
              key={presentation._id}
              className="bg-white rounded-lg shadow hover:shadow-lg transition-shadow duration-200"
            >
              <div className="p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  {presentation.title}
                </h3>
                <div className="text-sm text-gray-500 mb-4">
                  <p>Slides: {presentation.slides?.length || 0}</p>
                  <p>Created by: {presentation.creator?.name}</p>
                  <p>Updated: {new Date(presentation.updatedAt).toLocaleDateString()}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => navigate(`/editor/${presentation._id}`)}
                    className="flex-1 bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium transition duration-150"
                  >
                    Open
                  </button>
                  <button
                    onClick={() => deletePresentation(presentation._id)}
                    className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-md text-sm font-medium transition duration-150"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Dashboard;