import { Routes, Route, Navigate } from 'react-router-dom'

const Placeholder = ({ name }) => (
  <div className="p-4 text-green-800 font-semibold">{name} page</div>
)

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/reports" replace />} />
      <Route path="/login" element={<Placeholder name="Login" />} />
      <Route path="/report/new" element={<Placeholder name="New Report" />} />
      <Route path="/reports" element={<Placeholder name="Report Log" />} />
      <Route path="/dashboard" element={<Placeholder name="Dashboard" />} />
    </Routes>
  )
}