import React, { useEffect, useState, useRef } from 'react';
import SongCover from '../components/shared/SongCover';
import { useParams } from 'react-router-dom';
import { usePlayerStore, selectCurrentSong } from '../stores/usePlayerStore';
import { usePlaylist, useLibraryRefetch } from '../hooks/useLibraryQueries';
import { getAssetUrl } from '../utils/assets';
import { useSongHoverHighlight } from '../utils/useSongHoverHighlight';
import '../styles/playlist-detail.css';


const PlaylistDetail = () => {
    const { id } = useParams();
    const playSong = usePlayerStore((s) => s.playSong);
    const isPlaying = usePlayerStore((s) => s.isPlaying);
    const currentSong = usePlayerStore(selectCurrentSong);
    const { data: playlist } = usePlaylist(id);
    const { refetchPlaylists } = useLibraryRefetch();
    const [headerBg, setHeaderBg] = useState('linear-gradient(to right, #333, #111)');
    const imgRef = useRef(null);
    const { containerRef, highlightRef, onPointerMove, onPointerLeave } = useSongHoverHighlight();

    useEffect(() => {
        const handleRefresh = (e) => {
            if (!e.detail || String(e.detail.playlistId) === String(id)) {
                refetchPlaylists(id);
            }
        };
        window.addEventListener('refresh-playlist', handleRefresh);
        return () => window.removeEventListener('refresh-playlist', handleRefresh);
    }, [id, refetchPlaylists]);

    const handleImgLoad = () => {
        if (imgRef.current && window.ColorThief) {
            try {
                const colorThief = new window.ColorThief();
                const [r, g, b] = colorThief.getColor(imgRef.current);
                const dominantColor = `rgb(${r}, ${g}, ${b})`;
                const darkerColor = `rgb(${Math.max(r - 50, 0)}, ${Math.max(g - 50, 0)}, ${Math.max(b - 50, 0)})`;
                setHeaderBg(`linear-gradient(to right, ${dominantColor}, ${darkerColor})`);
            } catch (e) {
                console.error("Color extraction failed", e);
            }
        }
    };

    if (!playlist) return <div className="loading">Loading Playlist…</div>;

    return (
        <div className="playlist-detail-container">
            <section className="playlist-hero" style={{ background: headerBg }}>
                <div className="playlist-hero-content">
                    <div className="hero-poster">
                        <img
                            ref={imgRef}
                            src={playlist.poster}
                            alt={playlist.name}
                            onLoad={handleImgLoad}
                            onError={(e) => {
                                if (e.target.dataset.errorHandled) return;
                                e.target.dataset.errorHandled = true;
                                e.target.src = getAssetUrl(`playlist-posters/fallback/playlist-poster1.jpeg`);
                            }}
                            crossOrigin="anonymous"
                        />
                    </div>
                    <div className="hero-info">
                        <span className="info-badge">{playlist.isSmart ? 'Smart Playlist' : 'Playlist'}</span>
                        <h1 className="playlist-name">{playlist.name}</h1>
                        <p className="playlist-meta">
                            80,000+ Monthly Listeners • {playlist.songs.length} Tracks
                        </p>
                    </div>
                </div>
            </section>

            {/* Song Table */}
            <div
                className="song-list-container"
                ref={containerRef}
                onPointerMove={onPointerMove}
                onPointerLeave={onPointerLeave}
            >
                <div
                    className="hover-highlight"
                    ref={highlightRef}
                    aria-hidden="true"
                />
                <table className="song-table">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th></th>
                            <th>Title</th>
                            <th>Artist</th>
                            <th>Album</th>
                            <th className="table-length-header">⏱︎</th>
                            <th>Rating</th>
                        </tr>
                    </thead>
                    <tbody>
                        {playlist.songs.map((song, index) => {
                            const isActive = song.id === currentSong?.id;
                            return (
                                <tr
                                    key={song.id}
                                    className={`row ${isActive ? 'active-row' : ''}`}
                                    data-song-id={song.id}
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => playSong(index, playlist.songs, false, { playlistId: !playlist.isSmart && Number.isFinite(Number(id)) ? Number(id) : null })}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            playSong(index, playlist.songs, false, { playlistId: !playlist.isSmart && Number.isFinite(Number(id)) ? Number(id) : null });
                                        }
                                    }}
                                >
                                    <td className="table-index">{index + 1}</td>
                                    <td className="table-art">
                                        <SongCover
                                            src={song.albumArt}
                                            loading="lazy"
                                            className={`album-art ${isActive && isPlaying ? 'active-album-art' : ''}`}
                                            alt={song.title}
                                            onError={(e) => {
                                                if (e.target.dataset.errorHandled) return;
                                                e.target.dataset.errorHandled = true;
                                                e.target.src = getAssetUrl('album-arts/default.jpg');
                                            }}
                                        />
                                    </td>
                                    <td className="table-title">{song.title}</td>
                                    <td className="table-artist">{song.artists.join(", ")}</td>
                                    <td className="table-album">{song.album}</td>
                                    <td className="table-length">
                                        {Math.floor(song.duration / 60)}:{String(song.duration % 60).padStart(2, '0')}
                                    </td>
                                    <td className="star-rating">
                                        {"★".repeat(Math.floor(song.rating))}
                                        {song.rating % 1 > 0 ? "⯨" : ""}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default PlaylistDetail;
