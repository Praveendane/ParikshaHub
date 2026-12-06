
import { useState } from "react";
import "./App.css";

type Tab = "overview" | "application" | "admit-card" | "results";

function App() {
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [districts, setDistricts] = useState<string[]>([]);
  const [applicationNumber, setApplicationNumber] = useState("");
  const [applicationId, setApplicationId] = useState("");
  const [applicationStatus, setApplicationStatus] = useState("");
  const [paymentTransactionId, setPaymentTransactionId] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(false);

  const districtOptions = [
    "Hyderabad",
    "Rangareddy",
    "Medchal-Malkajgiri",
  ];

  function toggleDistrict(district: string) {
    setDistricts((current) =>
      current.includes(district)
        ? current.filter((item) => item !== district)
        : [...current, district]
    );
  }

  async function submitApplication(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");

    if (!fullName.trim() || !email.trim() || districts.length === 0) {
      setMessage(
        "Please complete all fields and select at least one district."
      );
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("http://localhost:4001/api/applications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          preferredDistricts: districts,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Application submission failed.");
      }

      if (!data.applicationId || !data.applicationNumber) {
        throw new Error(
          "Application was created, but its details were not returned."
        );
      }

      setApplicationId(data.applicationId);
      setApplicationNumber(data.applicationNumber);
      setApplicationStatus(data.status || "PENDING_PAYMENT");
      setPaymentTransactionId("");

      setMessage(
        `Application submitted successfully. Application Number: ${data.applicationNumber}`
      );

      setActiveTab("overview");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to submit application. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  async function makePayment() {
    if (!applicationId || applicationStatus === "PAID" || paymentLoading) {
      return;
    }

    setPaymentLoading(true);
    setMessage("");

    try {
      const response = await fetch(
        "http://localhost:4020/api/payments/simulate",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ applicationId }),
        }
      );

      const data = await response.json();

      if (!response.ok || data.paymentStatus !== "SUCCESS") {
        throw new Error(
          data.webhook?.error ||
            data.error ||
            "Payment could not be completed."
        );
      }

      setApplicationStatus("PAID");
      setPaymentTransactionId(data.transactionId || "");

      setMessage("Payment of ₹500 completed successfully!");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Payment failed. Please try again."
      );
    } finally {
      setPaymentLoading(false);
    }
  }

  const navigation = [
    { id: "overview", label: "Dashboard", icon: "⌂" },
    { id: "application", label: "New Application", icon: "▤" },
    { id: "admit-card", label: "Admit Card", icon: "▣" },
    { id: "results", label: "Results", icon: "▥" },
  ] as const;

  const registrationComplete = Boolean(applicationNumber);
  const paymentComplete = applicationStatus === "PAID";

  const progressSteps = [
    {
      number: "01",
      title: "Registration",
      description: "Complete your candidate details",
      completed: registrationComplete,
    },
    {
      number: "02",
      title: "Application & Payment",
      description: "Submit and pay the examination fee",
      completed: paymentComplete,
    },
    {
      number: "03",
      title: "Centre Allocation",
      description: "Get your examination centre",
      completed: false,
    },
    {
      number: "04",
      title: "Admit Card",
      description: "Download your admit card",
      completed: false,
    },
    {
      number: "05",
      title: "Examination & Results",
      description: "Attend the exam and view results",
      completed: false,
    },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">P</div>
          <div>
            <h2>ParikshaHub</h2>
            <span>EXAMINATION PORTAL</span>
          </div>
        </div>

        <div className="sidebar-section">MAIN MENU</div>

        <nav className="navigation">
          {navigation.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${
                activeTab === item.id ? "active" : ""
              }`}
              onClick={() => {
                setActiveTab(item.id);
                setMessage("");
              }}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon">?</div>
            <strong>Need assistance?</strong>
            <p>Contact examination support for help.</p>
            <a href="mailto:support@parikshahub.in">Get Support →</a>
          </div>
          <div className="sidebar-footer">© 2026 ParikshaHub</div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <div className="breadcrumb">Home / Candidate Portal</div>
            <h1>
              {navigation.find((item) => item.id === activeTab)?.label}
            </h1>
          </div>

          <div className="profile">
            <div className="notification">♧</div>
            <div className="avatar">C</div>
            <div>
              <strong>Candidate</strong>
              <span>Applicant Portal</span>
            </div>
          </div>
        </header>

        {message && (
          <div className="notice" role="status">
            {message}
          </div>
        )}

        {activeTab === "overview" && (
          <>
            <section className="welcome-banner">
              <div>
                <span className="eyebrow">
                  GOVERNMENT EXAMINATION PORTAL
                </span>
                <h2>Welcome to ParikshaHub</h2>
                <p>
                  Your journey towards a government career starts here.
                  Manage applications, payments, examination details and
                  results in one place.
                </p>
                <button
                  className="primary-button"
                  onClick={() => setActiveTab("application")}
                >
                  Start Application <span>→</span>
                </button>
              </div>

              <div className="banner-art" aria-hidden="true">
                <div className="art-circle">P</div>
                <div className="art-card">
                  ✦ &nbsp; YOUR FUTURE STARTS HERE
                </div>
              </div>
            </section>

            {registrationComplete && (
              <section className="panel" style={{ marginTop: 20 }}>
                <div className="panel-heading">
                  <div>
                    <h3>Application Submitted Successfully</h3>
                    <p>Your registration details are saved.</p>
                  </div>
                  <span className="fee-badge">₹500</span>
                </div>

                <p>
                  <strong>Application Number:</strong> {applicationNumber}
                </p>
                <p>
                  <strong>Application ID:</strong> {applicationId}
                </p>
                <p>
                  <strong>Applicant Name:</strong> {fullName}
                </p>
                <p>
                  <strong>Payment Status:</strong>{" "}
                  {applicationStatus || "PENDING_PAYMENT"}
                </p>

                {paymentComplete ? (
                  <div className="payment-success">
                    <strong>✓ Payment Successful</strong>
                    <p>Examination fee of ₹500 has been received.</p>
                    {paymentTransactionId && (
                      <p>
                        <strong>Transaction ID:</strong>{" "}
                        {paymentTransactionId}
                      </p>
                    )}
                  </div>
                ) : (
                  <div style={{ marginTop: 18 }}>
                    <p>
                      Complete your examination fee payment to proceed.
                    </p>
                    <button
                      className="primary-button"
                      onClick={makePayment}
                      disabled={paymentLoading || !applicationId}
                    >
                      {paymentLoading
                        ? "Processing Payment..."
                        : "Pay ₹500 Now →"}
                    </button>
                  </div>
                )}
              </section>
            )}

            <div className="section-heading">
              <div>
                <h2>Application Overview</h2>
                <p>Track your examination journey.</p>
              </div>
            </div>

            <section className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon blue">▤</div>
                <span>Total Applications</span>
                <strong>{registrationComplete ? "1" : "0"}</strong>
                <small>Applications submitted</small>
              </div>

              <div className="stat-card">
                <div className="stat-icon orange">₹</div>
                <span>Payment Status</span>
                <strong className="stat-label">
                  {applicationStatus || "Not submitted"}
                </strong>
                <small>Payment verification</small>
              </div>

              <div className="stat-card">
                <div className="stat-icon purple">▣</div>
                <span>Admit Card</span>
                <strong className="stat-label">Not issued</strong>
                <small>Awaiting allocation</small>
              </div>

              <div className="stat-card">
                <div className="stat-icon green">▥</div>
                <span>Examination Result</span>
                <strong className="stat-label">Awaited</strong>
                <small>Result announcement</small>
              </div>
            </section>

            <section className="content-grid">
              <div className="panel">
                <div className="panel-heading">
                  <h3>Application Progress</h3>
                  <span className="muted">Your journey</span>
                </div>

                {progressSteps.map((step, index) => (
                  <div className="progress-item" key={step.number}>
                    <div
                      className={`progress-number ${
                        step.completed ? "done" : ""
                      }`}
                    >
                      {step.number}
                    </div>
                    <div>
                      <strong>{step.title}</strong>
                      <p>{step.description}</p>
                    </div>
                    <span className="progress-status">
                      {step.completed
                        ? "COMPLETE"
                        : index === 0 && !registrationComplete
                          ? "START"
                          : "PENDING"}
                    </span>
                  </div>
                ))}
              </div>

              <div className="panel announcement-panel">
                <h3>Important Information</h3>

                <div className="announcement">
                  <span className="announcement-dot" />
                  <div>
                    <strong>Application portal</strong>
                    <p>
                      Register and submit your examination application.
                    </p>
                  </div>
                </div>

                <div className="announcement">
                  <span className="announcement-dot orange-dot" />
                  <div>
                    <strong>Examination updates</strong>
                    <p>
                      Check this portal for centre and admit card updates.
                    </p>
                  </div>
                </div>

                <div className="announcement">
                  <span className="announcement-dot green-dot" />
                  <div>
                    <strong>Candidate assistance</strong>
                    <p>
                      Keep your application number for future reference.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === "application" && (
          <section className="panel form-panel">
            <div className="panel-heading">
              <div>
                <h2>Candidate Application</h2>
                <p>
                  Enter your details to register for the examination.
                </p>
              </div>
              <span className="fee-badge">Application Fee: ₹500</span>
            </div>

            <form onSubmit={submitApplication}>
              <div className="form-section-title">
                Personal Information
              </div>

              <label htmlFor="fullName">Full Name *</label>
              <input
                id="fullName"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                required
              />

              <label htmlFor="email">Email Address *</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email address"
                required
              />

              <div className="form-section-title district-title">
                Examination Preferences
              </div>

              <label>Select Preferred Districts *</label>
              <p className="field-hint">
                Select one or more preferred districts for centre allocation.
              </p>

              <div className="district-options">
                {districtOptions.map((district) => (
                  <label className="district-option" key={district}>
                    <input
                      type="checkbox"
                      checked={districts.includes(district)}
                      onChange={() => toggleDistrict(district)}
                    />
                    {district}
                  </label>
                ))}
              </div>

              <div className="form-footer">
                <span>* Required fields</span>
                <button className="primary-button" disabled={loading}>
                  {loading ? "Submitting..." : "Submit Application →"}
                </button>
              </div>
            </form>
          </section>
        )}

        {activeTab === "admit-card" && (
          <section className="panel empty-state">
            <div className="empty-icon">▣</div>
            <h2>Admit Card</h2>
            <p>
              Your admit card will be available after successful application
              processing and examination centre allocation.
            </p>

            {applicationNumber && (
              <p className="application-ref">
                Application: {applicationNumber}
              </p>
            )}

            <span className="status-pill">Awaiting availability</span>
          </section>
        )}

        {activeTab === "results" && (
          <section className="panel empty-state">
            <div className="empty-icon">▥</div>
            <h2>Examination Results</h2>
            <p>
              Results will appear here after evaluation and official
              publication.
            </p>
            <span className="status-pill">
              Results not yet available
            </span>
          </section>
        )}

        <footer className="main-footer">
          ParikshaHub · Government Examination Management System
          <span>Secure Candidate Portal</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
