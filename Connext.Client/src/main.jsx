import React from 'react';
import ReactDOM from 'react-dom/client';

function App() {
  return (
    <main style={{ fontFamily: 'sans-serif', padding: '2rem', textAlign: 'center' }}>
      <h1>Connext Client</h1>
      <p>React SPA phuc vu qua Nginx cung domain voi API.</p>
    </main>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);