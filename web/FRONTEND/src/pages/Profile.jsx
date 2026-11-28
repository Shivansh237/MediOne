import { useAuth } from "../context/AuthContext";

function Profile() {
  const { user, logout } = useAuth();

  return (
    <div className="profile-page">
      <section className="welcome-section">
        <div>
          <p className="eyebrow">YOUR ACCOUNT</p>
          <h1>Profile</h1>
          <p className="muted-text">Your personal details and preferences.</p>
        </div>
      </section>

      {user && (
        <div className="dashboard-card" style={{ padding: "24px" }}>
          <p>
            <strong>Name:</strong> {user.displayName}
          </p>
          <p>
            <strong>Email:</strong> {user.email}
          </p>
          <p>
            <strong>Role:</strong> {user.role}
          </p>
          <p>
            <strong>Timezone:</strong> {user.timezone}
          </p>
          <button
            className="primary-button"
            onClick={logout}
            style={{ marginTop: "20px" }}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default Profile;
