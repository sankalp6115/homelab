import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import '../styles/artists.css';
import { getAssetUrl } from '../utils/assets';
import { useArtists } from '../hooks/useLibraryQueries';

const Artists = () => {
    const { data: artists = [], isLoading } = useArtists();

    const featuredArtists = artists.filter(a => a.image && a.image.trim() !== "");
    const otherArtists = artists.filter(a => !a.image || a.image.trim() === "");

    if (isLoading && artists.length === 0) {
        return <div className="loading">Loading Artists…</div>;
    }

    return (
        <div className="artists-container">
            <h2 className="heading artist-heading">Featured Artists</h2>
            <motion.div
                className="artists-grid"
                initial="hidden"
                animate="visible"
                variants={{
                    hidden: {},
                    visible: { transition: { staggerChildren: 0.04 } },
                }}
            >
                {featuredArtists.map(artist => (
                    <motion.div
                        key={artist.id}
                        variants={{
                            hidden: { opacity: 0, y: 12, scale: 0.96 },
                            visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } },
                        }}
                        whileHover={{ y: -5, scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                    >
                        <Link to={`/artist/${artist.id}`} className="artist-card">
                            <div className="artist-poster">
                                <img
                                    src={getAssetUrl(artist.image)}
                                    alt={artist.name}
                                    onError={(e) => {
                                        if (e.target.dataset.errorHandled) return;
                                        e.target.dataset.errorHandled = true;
                                        e.target.src = getAssetUrl('/assets/artist-images/default.jpg');
                                    }}
                                />
                            </div>
                            <span className="artist-title">{artist.name}</span>
                        </Link>
                    </motion.div>
                ))}
            </motion.div>

            {otherArtists.length > 0 && (
                <>
                    <h2 className="heading artist-heading mt-40">Other Artists</h2>
                    <div className="other-artists-list">
                        {otherArtists.map(artist => (
                            <Link to={`/artist/${artist.id}`} className="other-artist-item" key={artist.id}>
                                <span className="dot">•</span>
                                <span className="name">{artist.name}</span>
                            </Link>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
};
export default Artists;
