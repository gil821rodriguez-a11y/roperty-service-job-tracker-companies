"use client";

import {
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  Home,
  LogOut,
  Mail,
  Phone,
  Plus,
  Snowflake,
  Trees,
  UserPlus,
  Users,
  WalletCards,
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

type Customer = {
  id: string;
  name: string;
  phone: string;
  address: string;
  notes: string;
};

type JobStatus = "scheduled" | "completed" | "canceled";

type Job = {
  id: string;
  customerId: string;
  serviceType: string;
  scheduledDate: string;
  price: number;
  status: JobStatus;
  paid: boolean;
  notes: string;
};

type Page = "dashboard" | "customers" | "jobs" | "money";
type AuthMode = "sign-in" | "create-account";

type AuthSession = {
  access_token: string;
  refresh_token?: string;
  user?: {
    id?: string;
    email?: string;
    user_metadata?: {
      business_name?: string;
    };
  };
};

type JobRow = {
  id: string;
  customer_id: string;
  service_type: string;
  scheduled_date: string;
  price: number;
  status: JobStatus;
  paid: boolean;
  notes: string;
};

const sessionKey = "property-service-job-tracker-session";
const localCustomerKey = "dad-job-tracker-customers";
const localJobKey = "dad-job-tracker-jobs";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasSupabase = Boolean(supabaseUrl && supabaseAnonKey);

const serviceTypes = [
  "Landscaping",
  "Tree work",
  "Snow removal",
  "Mowing",
  "Mulch",
  "Cleanup",
  "Other",
];

const emptyCustomer = {
  name: "",
  phone: "",
  address: "",
  notes: "",
};

const emptyJob = {
  customerId: "",
  serviceType: "Landscaping",
  scheduledDate: "",
  price: "",
  status: "scheduled" as JobStatus,
  paid: "no",
  notes: "",
};

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function money(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount || 0);
}

function dateLabel(date: string) {
  if (!date) return "No date";
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function rowToJob(row: JobRow): Job {
  return {
    id: row.id,
    customerId: row.customer_id,
    serviceType: row.service_type,
    scheduledDate: row.scheduled_date,
    price: Number(row.price) || 0,
    status: row.status,
    paid: row.paid,
    notes: row.notes || "",
  };
}

function jobToRow(job: Job): JobRow {
  return {
    id: job.id,
    customer_id: job.customerId,
    service_type: job.serviceType,
    scheduled_date: job.scheduledDate,
    price: job.price,
    status: job.status,
    paid: job.paid,
    notes: job.notes,
  };
}

function jobChangesToRow(changes: Partial<Job>): Partial<JobRow> {
  const row: Partial<JobRow> = {};
  if (changes.customerId !== undefined) row.customer_id = changes.customerId;
  if (changes.serviceType !== undefined) row.service_type = changes.serviceType;
  if (changes.scheduledDate !== undefined) row.scheduled_date = changes.scheduledDate;
  if (changes.price !== undefined) row.price = changes.price;
  if (changes.status !== undefined) row.status = changes.status;
  if (changes.paid !== undefined) row.paid = changes.paid;
  if (changes.notes !== undefined) row.notes = changes.notes;
  return row;
}

export default function PropertyServiceJobTracker() {
  const [page, setPage] = useState<Page>("dashboard");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [customerForm, setCustomerForm] = useState(emptyCustomer);
  const [jobForm, setJobForm] = useState(emptyJob);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>("sign-in");
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [dataError, setDataError] = useState("");

  useEffect(() => {
    const savedSession = localStorage.getItem(sessionKey);

    if (hasSupabase && savedSession) {
      const parsed = JSON.parse(savedSession) as AuthSession;
      setSession(parsed);
      loadCloudData(parsed);
      return;
    }

    if (!hasSupabase) {
      setCustomers(JSON.parse(localStorage.getItem(localCustomerKey) || "[]"));
      setJobs(JSON.parse(localStorage.getItem(localJobKey) || "[]"));
    }
  }, []);

  useEffect(() => {
    if (!hasSupabase) {
      localStorage.setItem(localCustomerKey, JSON.stringify(customers));
    }
  }, [customers]);

  useEffect(() => {
    if (!hasSupabase) {
      localStorage.setItem(localJobKey, JSON.stringify(jobs));
    }
  }, [jobs]);

  useEffect(() => {
    if (!jobForm.customerId && customers[0]) {
      setJobForm((current) => ({ ...current, customerId: customers[0].id }));
    }
  }, [customers, jobForm.customerId]);

  const customerById = useMemo(() => {
    return new Map(customers.map((customer) => [customer.id, customer]));
  }, [customers]);

  const sortedJobs = useMemo(() => {
    return [...jobs].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  }, [jobs]);

  const today = todayKey();
  const jobsToday = sortedJobs.filter(
    (job) => job.scheduledDate === today && job.status === "scheduled"
  );
  const upcomingJobs = sortedJobs.filter(
    (job) => job.scheduledDate > today && job.status === "scheduled"
  );
  const unpaidCompletedJobs = sortedJobs.filter(
    (job) => job.status === "completed" && !job.paid
  );
  const unpaidTotal = unpaidCompletedJobs.reduce((sum, job) => sum + job.price, 0);
  const accountName =
    session?.user?.user_metadata?.business_name?.trim() ||
    session?.user?.email ||
    email;

  async function authRequest<T>(path: string, body: unknown): Promise<T> {
    const response = await fetch(`${supabaseUrl}/auth/v1/${path}`, {
      method: "POST",
      headers: {
        apikey: supabaseAnonKey || "",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(await response.text());
    }

    return response.json() as Promise<T>;
  }

  async function dataRequest<T>(
    activeSession: AuthSession,
    path: string,
    init: RequestInit = {}
  ): Promise<T> {
    const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: supabaseAnonKey || "",
        Authorization: `Bearer ${activeSession.access_token}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
        ...init.headers,
      },
    });

    if (!response.ok) {
      throw new Error(await response.text());
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return response.json() as Promise<T>;
  }

  async function loadCloudData(activeSession = session) {
    if (!activeSession) return;

    setLoading(true);
    try {
      const [customerRows, jobRows] = await Promise.all([
        dataRequest<Customer[]>(activeSession, "customers?select=*&order=name.asc"),
        dataRequest<JobRow[]>(activeSession, "jobs?select=*&order=scheduled_date.asc"),
      ]);
      setCustomers(customerRows);
      setJobs(jobRows.map(rowToJob));
      setDataError("");
    } catch {
      setDataError("Could not load this account's jobs.");
      signOut();
    } finally {
      setLoading(false);
    }
  }

  async function submitAuth(event: FormEvent) {
    event.preventDefault();

    if (!hasSupabase) {
      setAuthError("Supabase login is not configured yet.");
      return;
    }

    setLoading(true);
    setAuthError("");
    setNotice("");

    try {
      if (authMode === "create-account") {
        const trimmedBusinessName = businessName.trim();
        if (!trimmedBusinessName) {
          setAuthError("Add a business name or your name.");
          setLoading(false);
          return;
        }

        const created = await authRequest<AuthSession | { user?: unknown; session?: AuthSession | null }>(
          "signup",
          {
            email,
            password,
            data: {
              business_name: trimmedBusinessName,
            },
          }
        );
        const newSession = "access_token" in created ? created : created.session;

        if (!newSession) {
          setNotice("Account created. Check your email, then sign in.");
          setAuthMode("sign-in");
          setPassword("");
          return;
        }

        saveSession(newSession);
        await loadCloudData(newSession);
        return;
      }

      const signedIn = await authRequest<AuthSession>("token?grant_type=password", {
        email,
        password,
      });
      saveSession(signedIn);
      await loadCloudData(signedIn);
    } catch {
      setAuthError("Could not sign in. Check the email and password.");
    } finally {
      setLoading(false);
    }
  }

  function saveSession(activeSession: AuthSession) {
    setSession(activeSession);
    localStorage.setItem(sessionKey, JSON.stringify(activeSession));
    setEmail(activeSession.user?.email || email);
    setBusinessName(activeSession.user?.user_metadata?.business_name || businessName);
    setPassword("");
  }

  function signOut() {
    localStorage.removeItem(sessionKey);
    setSession(null);
    setCustomers([]);
    setJobs([]);
    setBusinessName("");
    setPassword("");
  }

  async function addCustomer(event: FormEvent) {
    event.preventDefault();
    const name = customerForm.name.trim();
    if (!name) return;

    const customer = {
      id: uid(),
      name,
      phone: customerForm.phone.trim(),
      address: customerForm.address.trim(),
      notes: customerForm.notes.trim(),
    };

    if (hasSupabase && session) {
      try {
        const [saved] = await dataRequest<Customer[]>(session, "customers", {
          method: "POST",
          body: JSON.stringify(customer),
        });
        setCustomers((current) => [saved, ...current]);
      } catch {
        setDataError("Could not save customer.");
        return;
      }
    } else {
      setCustomers((current) => [customer, ...current]);
    }

    setCustomerForm(emptyCustomer);
    setJobForm((current) => ({ ...current, customerId: current.customerId || customer.id }));
  }

  async function addJob(event: FormEvent) {
    event.preventDefault();
    if (!jobForm.customerId || !jobForm.scheduledDate) return;

    const job = {
      id: uid(),
      customerId: jobForm.customerId,
      serviceType: jobForm.serviceType.trim() || "Other",
      scheduledDate: jobForm.scheduledDate,
      price: Number(jobForm.price) || 0,
      status: jobForm.status,
      paid: jobForm.paid === "yes",
      notes: jobForm.notes.trim(),
    };

    if (hasSupabase && session) {
      try {
        const [saved] = await dataRequest<JobRow[]>(session, "jobs", {
          method: "POST",
          body: JSON.stringify(jobToRow(job)),
        });
        setJobs((current) => [rowToJob(saved), ...current]);
      } catch {
        setDataError("Could not save job.");
        return;
      }
    } else {
      setJobs((current) => [job, ...current]);
    }

    setJobForm({
      ...emptyJob,
      customerId: customers[0]?.id || "",
      scheduledDate: jobForm.scheduledDate,
    });
  }

  async function updateJob(id: string, changes: Partial<Job>) {
    if (hasSupabase && session) {
      try {
        await dataRequest<JobRow[]>(session, `jobs?id=eq.${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: JSON.stringify(jobChangesToRow(changes)),
        });
      } catch {
        setDataError("Could not update job.");
        return;
      }
    }

    setJobs((current) =>
      current.map((job) => (job.id === id ? { ...job, ...changes } : job))
    );
  }

  async function removeCustomer(id: string) {
    if (hasSupabase && session) {
      try {
        await dataRequest<undefined>(session, `customers?id=eq.${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
      } catch {
        setDataError("Could not remove customer.");
        return;
      }
    }

    setCustomers((current) => current.filter((customer) => customer.id !== id));
    setJobs((current) => current.filter((job) => job.customerId !== id));
  }

  async function removeJob(id: string) {
    if (hasSupabase && session) {
      try {
        await dataRequest<undefined>(session, `jobs?id=eq.${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
      } catch {
        setDataError("Could not remove job.");
        return;
      }
    }

    setJobs((current) => current.filter((job) => job.id !== id));
  }

  if (hasSupabase && !session) {
    return (
      <main className="auth-shell">
        <section className="auth-card">
          <div className="auth-mark">
            <Mail size={30} />
          </div>
          <p className="eyebrow">Private account</p>
          <h1>Property Service Job Tracker</h1>
          <div className="auth-toggle">
            <button
              className={authMode === "sign-in" ? "toggle-active" : ""}
              onClick={() => setAuthMode("sign-in")}
              type="button"
            >
              Sign in
            </button>
            <button
              className={authMode === "create-account" ? "toggle-active" : ""}
              onClick={() => setAuthMode("create-account")}
              type="button"
            >
              Create account
            </button>
          </div>
          <form className="form" onSubmit={submitAuth}>
            {authMode === "create-account" && (
              <Field
                label="Business or name"
                value={businessName}
                onChange={setBusinessName}
                autoComplete="organization"
                required
              />
            )}
            <Field
              label="Email"
              type="email"
              value={email}
              onChange={setEmail}
              autoComplete="email"
              required
            />
            <Field
              label="Password"
              type="password"
              value={password}
              onChange={setPassword}
              inputMode="text"
              autoComplete={authMode === "sign-in" ? "current-password" : "new-password"}
              minLength={6}
              required
            />
            {notice && <p className="notice-text">{notice}</p>}
            {authError && <p className="error-text">{authError}</p>}
            <button className="primary-action" type="submit" disabled={loading}>
              <Mail size={20} /> {loading ? "Working..." : authMode === "sign-in" ? "Sign In" : "Create Account"}
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">{hasSupabase ? "Account job tracker" : "Local phone tracker"}</p>
          <h1>Property Service Job Tracker</h1>
          {hasSupabase && accountName && <p className="account-name">{accountName}</p>}
        </div>
        <div className="top-actions">
          {hasSupabase && (
            <button className="icon-button" onClick={signOut} aria-label="Sign out" title="Sign out">
              <LogOut size={21} />
            </button>
          )}
          <div className="brand-mark">
            <Trees size={26} />
            <Snowflake size={18} />
          </div>
        </div>
      </header>

      <nav className="tabs" aria-label="Main navigation">
        <Tab label="Home" icon={<Home size={18} />} active={page === "dashboard"} onClick={() => setPage("dashboard")} />
        <Tab label="Customers" icon={<Users size={18} />} active={page === "customers"} onClick={() => setPage("customers")} />
        <Tab label="Jobs" icon={<ClipboardList size={18} />} active={page === "jobs"} onClick={() => setPage("jobs")} />
        <Tab label="Owed" icon={<WalletCards size={18} />} active={page === "money"} onClick={() => setPage("money")} />
      </nav>

      <div className={hasSupabase ? "sync-banner cloud" : "sync-banner local"}>
        <Users size={17} />
        {hasSupabase ? `Signed in${accountName ? ` as ${accountName}` : ""}` : "Local mode until Supabase Auth is connected"}
      </div>

      {dataError && <p className="error-box">{dataError}</p>}

      {page === "dashboard" && (
        <section className="page-stack">
          <div className="summary-grid">
            <SummaryCard title="Today" value={jobsToday.length.toString()} icon={<CalendarDays size={20} />} />
            <SummaryCard title="Upcoming" value={upcomingJobs.length.toString()} icon={<ClipboardList size={20} />} />
            <SummaryCard title="Unpaid" value={money(unpaidTotal)} icon={<DollarSign size={20} />} strong />
          </div>

          <div className="quick-actions">
            <button className="primary-action" onClick={() => setPage("jobs")}>
              <Plus size={20} /> Add Job
            </button>
            <button className="secondary-action" onClick={() => setPage("customers")}>
              <UserPlus size={20} /> Add Customer
            </button>
          </div>

          <Panel title="Jobs scheduled today">
            <JobList jobs={jobsToday} customerById={customerById} empty="No jobs scheduled today." onMarkPaid={(id) => updateJob(id, { paid: true })} />
          </Panel>

          <Panel title="Upcoming jobs">
            <JobList jobs={upcomingJobs.slice(0, 6)} customerById={customerById} empty="No upcoming jobs yet." onMarkPaid={(id) => updateJob(id, { paid: true })} />
          </Panel>
        </section>
      )}

      {page === "customers" && (
        <section className="page-stack">
          <Panel title="Add customer">
            <form className="form" onSubmit={addCustomer}>
              <Field label="Name" value={customerForm.name} onChange={(value) => setCustomerForm({ ...customerForm, name: value })} required />
              <Field label="Phone" value={customerForm.phone} onChange={(value) => setCustomerForm({ ...customerForm, phone: value })} inputMode="tel" />
              <Field label="Address" value={customerForm.address} onChange={(value) => setCustomerForm({ ...customerForm, address: value })} />
              <TextArea label="Notes" value={customerForm.notes} onChange={(value) => setCustomerForm({ ...customerForm, notes: value })} />
              <button className="primary-action" type="submit">
                <UserPlus size={20} /> Save Customer
              </button>
            </form>
          </Panel>

          <Panel title="Customers">
            {customers.length === 0 ? (
              <p className="empty">No customers yet.</p>
            ) : (
              <div className="list">
                {customers.map((customer) => (
                  <article className="item" key={customer.id}>
                    <div className="item-main">
                      <h3>{customer.name}</h3>
                      {customer.phone && <p><Phone size={15} /> {customer.phone}</p>}
                      {customer.address && <p>{customer.address}</p>}
                      {customer.notes && <p className="muted">{customer.notes}</p>}
                    </div>
                    <button className="text-button danger" onClick={() => removeCustomer(customer.id)}>Remove</button>
                  </article>
                ))}
              </div>
            )}
          </Panel>
        </section>
      )}

      {page === "jobs" && (
        <section className="page-stack">
          <Panel title="Add job">
            <form className="form" onSubmit={addJob}>
              <label className="field">
                <span>Customer</span>
                <select value={jobForm.customerId} onChange={(event) => setJobForm({ ...jobForm, customerId: event.target.value })} required>
                  <option value="">Choose customer</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>{customer.name}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Service type</span>
                <select value={jobForm.serviceType} onChange={(event) => setJobForm({ ...jobForm, serviceType: event.target.value })}>
                  {serviceTypes.map((service) => (
                    <option key={service} value={service}>{service}</option>
                  ))}
                </select>
              </label>
              <Field label="Scheduled date" type="date" value={jobForm.scheduledDate} onChange={(value) => setJobForm({ ...jobForm, scheduledDate: value })} required />
              <Field label="Price" type="number" value={jobForm.price} onChange={(value) => setJobForm({ ...jobForm, price: value })} inputMode="decimal" min="0" step="0.01" />
              <label className="field">
                <span>Status</span>
                <select value={jobForm.status} onChange={(event) => setJobForm({ ...jobForm, status: event.target.value as JobStatus })}>
                  <option value="scheduled">Scheduled</option>
                  <option value="completed">Completed</option>
                  <option value="canceled">Canceled</option>
                </select>
              </label>
              <label className="field">
                <span>Paid</span>
                <select value={jobForm.paid} onChange={(event) => setJobForm({ ...jobForm, paid: event.target.value })}>
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </label>
              <TextArea label="Notes" value={jobForm.notes} onChange={(value) => setJobForm({ ...jobForm, notes: value })} />
              <button className="primary-action" type="submit" disabled={customers.length === 0}>
                <Plus size={20} /> Save Job
              </button>
              {customers.length === 0 && <p className="hint">Add a customer before adding a job.</p>}
            </form>
          </Panel>

          <Panel title="Jobs">
            {sortedJobs.length === 0 ? (
              <p className="empty">No jobs yet.</p>
            ) : (
              <JobList
                jobs={sortedJobs}
                customerById={customerById}
                empty="No jobs yet."
                showControls
                onStatus={(id, status) => updateJob(id, { status })}
                onPaid={(id, paid) => updateJob(id, { paid })}
                onRemove={removeJob}
                onMarkPaid={(id) => updateJob(id, { paid: true })}
              />
            )}
          </Panel>
        </section>
      )}

      {page === "money" && (
        <section className="page-stack">
          <div className="owed-header">
            <div>
              <p className="eyebrow">Unpaid completed jobs</p>
              <h2>{money(unpaidTotal)}</h2>
            </div>
            <DollarSign size={34} />
          </div>
          <Panel title="Money owed">
            <JobList jobs={unpaidCompletedJobs} customerById={customerById} empty="No unpaid completed jobs." owedMode onMarkPaid={(id) => updateJob(id, { paid: true })} />
          </Panel>
        </section>
      )}
    </main>
  );
}

function Tab({
  label,
  icon,
  active,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button className={active ? "tab active" : "tab"} onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

function SummaryCard({
  title,
  value,
  icon,
  strong,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <article className={strong ? "summary-card strong" : "summary-card"}>
      <div>{icon}</div>
      <span>{title}</span>
      <strong>{value}</strong>
    </article>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  ...props
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type">) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type={type} value={value} onChange={(event) => onChange(event.target.value)} {...props} />
    </label>
  );
}

function TextArea({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <textarea value={value} onChange={(event) => onChange(event.target.value)} rows={3} />
    </label>
  );
}

function JobList({
  jobs,
  customerById,
  empty,
  owedMode,
  showControls,
  onMarkPaid,
  onStatus,
  onPaid,
  onRemove,
}: {
  jobs: Job[];
  customerById: Map<string, Customer>;
  empty: string;
  owedMode?: boolean;
  showControls?: boolean;
  onMarkPaid: (id: string) => void;
  onStatus?: (id: string, status: JobStatus) => void;
  onPaid?: (id: string, paid: boolean) => void;
  onRemove?: (id: string) => void;
}) {
  if (jobs.length === 0) return <p className="empty">{empty}</p>;

  return (
    <div className="list">
      {jobs.map((job) => {
        const customer = customerById.get(job.customerId);
        return (
          <article className="item job-item" key={job.id}>
            <div className="item-main">
              <div className="job-title-row">
                <h3>{customer?.name || "Unknown customer"}</h3>
                <strong>{money(job.price)}</strong>
              </div>
              <p>{job.serviceType} - {dateLabel(job.scheduledDate)}</p>
              {owedMode && customer?.phone && <p><Phone size={15} /> {customer.phone}</p>}
              {job.notes && <p className="muted">{job.notes}</p>}
              <div className="chips">
                <span className={`chip ${job.status}`}>{job.status}</span>
                <span className={job.paid ? "chip paid" : "chip unpaid"}>{job.paid ? "paid" : "unpaid"}</span>
              </div>
            </div>
            {owedMode && (
              <button className="mark-paid" onClick={() => onMarkPaid(job.id)}>
                <CheckCircle2 size={18} /> Mark paid
              </button>
            )}
            {showControls && (
              <div className="job-controls">
                <select value={job.status} onChange={(event) => onStatus?.(job.id, event.target.value as JobStatus)} aria-label="Job status">
                  <option value="scheduled">Scheduled</option>
                  <option value="completed">Completed</option>
                  <option value="canceled">Canceled</option>
                </select>
                <select value={job.paid ? "yes" : "no"} onChange={(event) => onPaid?.(job.id, event.target.value === "yes")} aria-label="Paid">
                  <option value="no">Unpaid</option>
                  <option value="yes">Paid</option>
                </select>
                <button className="text-button danger" onClick={() => onRemove?.(job.id)}>Remove</button>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
