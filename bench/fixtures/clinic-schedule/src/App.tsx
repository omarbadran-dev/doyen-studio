import Schedule from './screens/Schedule';

export default function App() {
  return (
    <>
      <header className="topbar">
        <span className="brand">Noura Dental</span>
        <span className="topbar-sub">Front desk</span>
      </header>
      <main className="page">
        <h1>Today's schedule</h1>
        <Schedule />
      </main>
    </>
  );
}
