import React, { useEffect, useState } from 'react';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useWallpapers, useUploadWallpaper } from '../hooks/useLibraryQueries';
import '../styles/Settings.css';
import { buildApiUrl } from '../utils/api';

const Settings = () => {
  const playbackRate = usePlayerStore((s) => s.playbackRate);
  const setPlaybackRate = usePlayerStore((s) => s.setPlaybackRate);
  const isOnekoEnabled = useSettingsStore((s) => s.isOnekoEnabled);
  const setIsOnekoEnabled = useSettingsStore((s) => s.setIsOnekoEnabled);
  const apiBase = useSettingsStore((s) => s.apiBase);
  const updateApiBase = useSettingsStore((s) => s.updateApiBase);
  const wallpaper = useSettingsStore((s) => s.wallpaper);
  const updateWallpaper = useSettingsStore((s) => s.updateWallpaper);
  const [isSpeedEnabled, setIsSpeedEnabled] = useState(false);
  const { data: wallpaperArray = [] } = useWallpapers();
  const uploadWallpaper = useUploadWallpaper();
  const [backendIp, setBackendIp] = useState(apiBase || '');
  const [uploadError, setUploadError] = useState('');
  const isUploadingWallpaper = uploadWallpaper.isPending;

  useEffect(() => {
    const channel = new BroadcastChannel("music_channel");
    channel.onmessage = (event) => {
      const { action, value } = event.data;
      if (action === "toggleSpeedControl") setIsSpeedEnabled(value);
    };

    return () => channel.close();
  }, []);

  useEffect(() => {
    setBackendIp(apiBase || '');
  }, [apiBase]);

  const toggleOneko = () => {
    const newVal = !isOnekoEnabled;
    setIsOnekoEnabled(newVal);
    const channel = new BroadcastChannel("music_channel");
    channel.postMessage({ action: "toggleOneko", value: newVal });
    channel.close();
  };

  const handleWallpaperUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    setUploadError('');
    try {
      const newWallpaper = await uploadWallpaper.mutateAsync(formData);
      const newUrl = buildApiUrl(`/api/wallpaper/${newWallpaper.filename}`);
      updateWallpaper(newUrl);
    } catch (err) {
      setUploadError(err.message || 'Failed to upload wallpaper');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <section className="settings-page">
      <h1 className="settings-title">Music Player Settings</h1>

      <div className="setting-card row-layout">
        <span className="setting-label">Oneko Cat:</span>
        <button
          type="button"
          onClick={toggleOneko}
          className={`setting-btn ${isOnekoEnabled ? 'setting-btn-danger' : 'setting-btn-primary'}`}
        >
          {isOnekoEnabled ? 'Disable Oneko' : 'Enable Oneko'}
        </button>
      </div>

      <div className="setting-card row-layout">
        <span className="backend_ip setting-label">Backend IP:</span>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <input
            type="text"
            name="backend_ip"
            id="backend_ip"
            className='setting-input'
            value={backendIp}
            onChange={(e) => setBackendIp(e.target.value)}
            placeholder="http://localhost:8000"
          />
          <button type="button" className="setting-btn setting-btn-primary" onClick={() => updateApiBase(backendIp)}>
            Apply
          </button>
        </div>
      </div>

      <div className="setting-card row-layout">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <span className="setting-label">Wallpaper</span>
            <label className="setting-btn setting-btn-primary" style={{ cursor: isUploadingWallpaper ? 'wait' : 'pointer' }}>
              {isUploadingWallpaper ? 'Uploading...' : 'Upload Wallpaper'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleWallpaperUpload}
                disabled={isUploadingWallpaper}
                style={{ display: 'none' }}
              />
            </label>
            {uploadError && <span style={{ color: '#ef4444', fontSize: '0.875rem' }}>{uploadError}</span>}
          </div>
          <div className="setting-slider">
            {wallpaperArray.map((item, index) => {
              const filename = typeof item === 'object' && item !== null ? item.filename : item;
              const imgUrl = buildApiUrl(`/api/wallpaper/${filename}`);
              return (
                <img
                  src={imgUrl}
                  key={index}
                  alt={typeof item === 'object' && item?.name ? item.name : filename}
                  className={`setting-wallpaper ${wallpaper === imgUrl ? 'active-wallpaper' : ''}`}
                  onClick={() => updateWallpaper(imgUrl)}
                  style={{ cursor: 'pointer' }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

export default Settings;
