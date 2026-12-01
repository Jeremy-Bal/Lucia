/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react';
import './App.css';

function App() {
  const [user, setUser] = useState<any>(null);
  const [playlists, setPlaylists] = useState<any[]>([]);

  useEffect(() => {

    fetch(
      'http://127.0.0.1:3000/auth/me',
      {
        credentials: 'include'
      }
    )
      .then(res => res.json())
      .then(data => {
        console.log(data);
        if (data.authenticated) {
          setUser(data.user);
          return;
        }
        if (data.reauthRequired) {
          window.location.href =
            'http://127.0.0.1:3000/auth/spotify';
        }
      });

    fetch(
      'http://127.0.0.1:3000/auth/spotify/playlists',
      {
        credentials: 'include'
      }
    )
      .then(response => response.json())
      .then(data => {
        if (data.items) setPlaylists(data.items);

        if (data.reauthRequired) {
          window.location.href =
            'http://127.0.0.1:3000/auth/spotify';
        }
      });

  }, []);
  const connectSpotify = () => {
    window.location.href = "http://127.0.0.1:3000/auth/spotify";
  }

  return (
    <>
      <h1>Hello {user ? user.display_name : 'Lucas fdp'} !</h1>
      {user?.images?.[0]?.url && (
        <img
          src={user.images[0].url}
          alt={user.display_name}
          width={420}
          style={{ marginLeft: 'auto', marginRight: 'auto' }}
        />

      )}
      <div>
        {playlists.map(playlist => (
          <div key={playlist.id}>
            <h2>{playlist.name}</h2>

            {playlist.images?.[0]?.url && (
              <img
                src={playlist.images[0].url}
                alt={playlist.name}
                width={120}
              />
            )}

            <p>
              {playlist.tracks?.total} titres
            </p>
          </div>
        ))}
      </div>
      {!user && <button onClick={connectSpotify}>se connecter à Spotify</button>}
    </>
  )
}

export default App
