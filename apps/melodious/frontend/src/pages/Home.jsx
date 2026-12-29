import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { usePlaylists, useLibraryRefetch } from '../hooks/useLibraryQueries';
import { getAssetUrl } from '../utils/assets';
import { buildApiUrl } from '../utils/api';
import { prepareLibraryImage } from '../utils/libraryImage';
import '../styles/home.css';

const Home = () => {
  const { data: playlists = [] } = usePlaylists();
  const { refetchPlaylists } = useLibraryRefetch();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [playlistName, setPlaylistName] = useState("");
  const [posterFile, setPosterFile] = useState(null);
  const [posterPreview, setPosterPreview] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const genres = [
    { name: 'Dance Beat', color: '#ff0844' },
    { name: 'Electro Pop', color: '#ffb199' },
    { name: 'Alternative Indie', color: 'chartreuse' },
    { name: 'Hip Hop', color: 'violet' }
  ];

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setPlaylistName("");
    setPosterFile(null);
    if (posterPreview) {
      URL.revokeObjectURL(posterPreview);
    }
    setPosterPreview(null);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (file.type.startsWith('image/')) {
        setPosterFile(file);
        setPosterPreview(URL.createObjectURL(file));
      }
    }
  };

  const handleFileChange = (e) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const file = files[0];
      setPosterFile(file);
      setPosterPreview(URL.createObjectURL(file));
    }
  };

  const handleCreatePlaylist = async (e) => {
    e.preventDefault();
    if (!playlistName.trim()) return;

    try {
      const formData = new FormData();
      formData.append("name", playlistName.trim());
      if (posterFile) {
        const { blob, filename } = await prepareLibraryImage(posterFile, posterFile.name, 640);
        formData.append("poster", blob, filename);
      }

      const response = await fetch(buildApiUrl('/api/playlists/'), {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Failed to create playlist");
      }

      await refetchPlaylists();
      handleCloseModal();
    } catch (err) {
      console.error(err);
      alert("Failed to create playlist: " + err.message);
    }
  };

  return (
    <div className="home-container">
      {/* Hero Background */}
      <div className="home-hero-bg"></div>

      <div className="home-content">
        {/* Your Playlists */}
        <section className="home-section">
          <div className="section-header">
            <h2 className="heading">Your Playlists</h2>
            <button type="button" className="create-playlist-btn" onClick={() => setIsModalOpen(true)}>
              <span style={{ fontSize: '1.2rem', lineHeight: 1 }}>+</span> Create Playlist
            </button>
          </div>
          <motion.div
            className="playlists-grid"
            initial="hidden"
            animate="visible"
            variants={{
              hidden: {},
              visible: { transition: { staggerChildren: 0.045 } },
            }}
          >
            {playlists.map(pl => (
              <motion.div
                key={pl.id}
                variants={{
                  hidden: { opacity: 0, y: 14, scale: 0.96 },
                  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } },
                }}
                whileHover={{ y: -6, scale: 1.025 }}
                whileTap={{ scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              >
                <Link
                  to={`/playlist/${pl.id}`}
                  className="playlist-card-link"
                  data-playlist-id={pl.id}
                  data-playlist-name={pl.name}
                >
                  <div className="playlist-card">
                    <div className="playlist-poster" style={{ position: 'relative' }}>
                      {pl.isSmart && (
                        <span
                          style={{
                            position: 'absolute',
                            top: 8,
                            left: 8,
                            zIndex: 2,
                            padding: '3px 8px',
                            borderRadius: '999px',
                            fontSize: '10px',
                            fontWeight: 700,
                            letterSpacing: '0.6px',
                            background: 'linear-gradient(135deg, rgba(88, 28, 135, 0.9), rgba(190, 24, 93, 0.9))',
                            color: '#fde047',
                            border: '1px solid rgba(253, 224, 71, 0.45)',
                            boxShadow: '0 2px 10px rgba(0, 0, 0, 0.45)',
                            backdropFilter: 'blur(6px)',
                          }}
                        >
                          ✨ SMART MIX
                        </span>
                      )}
                      <img
                        src={getAssetUrl(pl.poster)}
                        alt={pl.name}
                        loading="lazy"
                        onError={(e) => { 
                          if (e.target.dataset.errorHandled) return;
                          e.target.dataset.errorHandled = true;
                          e.target.src = getAssetUrl(`playlist-posters/fallback/playlist-poster1.jpeg`); 
                        }}
                      />
                      <div className="playlist-overlay">
                        <span className="playlist-title">{pl.name}</span>
                      </div>
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        </section>

        {/* Top Genres */}
        <section className="home-section">
          <div className="section-header">
            <h2 className="heading">Top Genres</h2>
          </div>
          <div className="genres-flex">
            {genres.map((genre, idx) => (
              <motion.div
                className="genre-chip"
                key={genre.name}
                style={{ backgroundColor: genre.color }}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.05, duration: 0.22 }}
                whileHover={{ y: -3, scale: 1.06 }}
                whileTap={{ scale: 0.95 }}
              >
                {genre.name}
              </motion.div>
            ))}
          </div>
        </section>
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            className="modal-overlay"
            onClick={handleCloseModal}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <motion.div
              className="modal-box"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            >
            <div className="modal-header">
              <button type="button" className="modal-close-btn" onClick={handleCloseModal}>&times;</button>
            </div>
            <form onSubmit={handleCreatePlaylist} className="modal-form">
              <div className="form-group">
                <label className="form-label">Playlist Name</label>
                <input
                  type="text"
                  className="form-input"
                  value={playlistName}
                  onChange={(e) => setPlaylistName(e.target.value)}
                  placeholder="My Awesome Playlist"
                  required
                  autoFocus
                />
              </div>
              <div className="form-group">
                <label className="form-label">Cover Poster</label>
                <div
                  className={`modal-dropzone ${isDragOver ? 'dragover' : ''}`}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => document.getElementById('poster-file-input').click()}
                >
                  <input
                    type="file"
                    id="poster-file-input"
                    style={{ display: 'none' }}
                    accept="image/*"
                    onChange={handleFileChange}
                  />
                  {posterPreview ? (
                    <img src={posterPreview} className="preview-img" alt="Poster preview" />
                  ) : (
                    <div className="modal-dropzone-content">
                      <div style={{ fontSize: '2rem', marginBottom: '8px' }}></div>
                      Drag & drop an image here, or click to browse
                      <span>If empty, a random poster will be chosen</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="modal-actions">
                <button type="button" className="modal-btn cancel" onClick={handleCloseModal}>
                  Cancel
                </button>
                <button type="submit" className="modal-btn confirm" disabled={!playlistName.trim()}>
                  Create
                </button>
              </div>
            </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Home;
