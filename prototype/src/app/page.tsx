"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { calculateBalances, formatMoney, type Expense, type Group, type Member } from "@/lib/splitsmart";

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });
type Action = "group" | "member" | "expense";

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
}

async function loadGroups(signal?: AbortSignal): Promise<Group[]> {
  const response = await fetch("/api/groups", { cache: "no-store", signal });
  if (!response.ok) throw new Error("Could not load groups. Try again.");
  return response.json();
}

export default function Home() {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeForm, setActiveForm] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const group = groups?.find(({ id }) => id === selectedId) ?? groups?.[0];
  const balances = group ? calculateBalances(group) : new Map<number, number>();
  const memberNames = new Map(group?.members.map(({ id, name }) => [id, name]));
  const spent = group?.expenses.reduce((total, expense) => total + expense.amountCents, 0) ?? 0;

  useEffect(() => {
    const controller = new AbortController();
    loadGroups(controller.signal)
      .then((savedGroups) => {
        setGroups(savedGroups);
        const id = Number(new URLSearchParams(window.location.search).get("group"));
        if (savedGroups.some((group) => group.id === id)) setSelectedId(id);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError("Could not load groups. Refresh to retry.");
      });
    return () => controller.abort();
  }, []);

  function selectGroup(id: number) {
    setSelectedId(id);
    const url = new URL(window.location.href);
    url.searchParams.set("group", String(id));
    window.history.replaceState(null, "", url);
    setActiveForm(null);
  }

  function openForm(action: Action) {
    setError("");
    setActiveForm(action);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeForm || saving) return;
    const form = new FormData(event.currentTarget);
    const action = activeForm;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          groupId: group?.id,
          name: form.get("name"),
          description: form.get("description"),
          amount: form.get("amount"),
          payerId: Number(form.get("payerId")),
          participantIds: form.getAll("participantId").map(Number),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save your changes.");
      if (action === "group") {
        const newGroup: Group = { ...result, members: [], expenses: [] };
        setGroups((previous) => [...(previous ?? []), newGroup]);
        selectGroup(newGroup.id);
      } else {
        setGroups((previous) => previous?.map((item) => {
          if (item.id !== group?.id) return item;
          return action === "member"
            ? { ...item, members: [...item.members, result as Member] }
            : { ...item, expenses: [result as Expense, ...item.expenses] };
        }) ?? null);
      }
      setActiveForm(null);
      setAnnouncement({ group: "Group created.", member: "Member added.", expense: "Expense recorded." }[action]);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save your changes.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link className="brand" href="/"><span className="brand-mark" aria-hidden="true">S</span>SplitSmart</Link>
        <nav aria-label="Groups">
          <div className="nav-heading"><h2>Your groups</h2><button className="nav-add" aria-label="New group" onClick={() => openForm("group")} disabled={!groups}>+</button></div>
          <div className="group-list">
            {groups?.map((item) => (
              <button key={item.id} className="group-link" aria-current={item.id === group?.id ? "true" : undefined} onClick={() => selectGroup(item.id)}>
                <span className="group-icon" aria-hidden="true">{initials(item.name)}</span><span>{item.name}</span>
              </button>
            ))}
            {groups?.length === 0 && <p className="nav-empty">Your groups will appear here.</p>}
          </div>
        </nav>
      </aside>

      <main className="dashboard">
        <div className="topbar">
          <span>Workspace <span aria-hidden="true">/</span> {group ? "Group overview" : "Groups"}</span>
          <button className="button secondary" onClick={() => openForm("group")} disabled={!groups}>+ New group</button>
        </div>
        <p className="sr-only" role="status">{announcement}</p>
        {loadError && <p className="panel error" role="alert">{loadError}</p>}
        {!groups && !loadError && <p role="status">Loading groups…</p>}
        {groups && !group && (
          <section className="hero empty-hero">
            <div><h1>Shared expenses, made simple.</h1><p>Create a group to add people, record expenses, and see everyone’s balance.</p></div>
            <button className="button hero-button" onClick={() => openForm("group")}>+ Create a group</button>
          </section>
        )}
        {group && (
          <>
            <header className="hero">
              <div><h1>{group.name}</h1><p>{group.members.length} {group.members.length === 1 ? "member" : "members"} · {group.expenses.length} {group.expenses.length === 1 ? "expense" : "expenses"}</p></div>
              <button className="button hero-button" onClick={() => openForm("expense")} disabled={!group.members.length}>+ Add expense</button>
            </header>

            <section className="metrics grid gap-4 sm:grid-cols-3" aria-label="Group summary">
              <article className="metric"><span>Total expenses</span><strong>{formatMoney(spent)}</strong></article>
              <article className="metric"><span>Recorded expenses</span><strong>{group.expenses.length}</strong></article>
              <article className="metric"><span>Group members</span><strong>{group.members.length}</strong></article>
            </section>

            <div className="detail-grid">
              <section className="panel">
                <div className="panel-heading"><div><h2>Expense history</h2><p>Payments and each participant’s share.</p></div></div>
                {group.expenses.length === 0 && <p className="empty">{group.members.length ? "No expenses recorded yet." : "Add a member to start recording expenses."}</p>}
                <ul className="entries">
                  {group.expenses.map((expense) => (
                    <li key={expense.id}>
                      <details className="expense">
                        <summary>
                          <span className="expense-icon" aria-hidden="true">$</span>
                          <span className="entry-title"><strong>{expense.description}</strong><small>{memberNames.get(expense.payerId)} paid · {dateFormat.format(new Date(expense.createdAt))}</small></span>
                          <strong className="amount">{formatMoney(expense.amountCents)}</strong>
                        </summary>
                        <ul className="shares" aria-label="Participant shares">
                          {expense.shares.map((share) => <li key={share.memberId}><span>{memberNames.get(share.memberId)}</span><strong>{formatMoney(share.amountCents)}</strong></li>)}
                        </ul>
                      </details>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="panel">
                <div className="panel-heading"><div><h2>Member balances</h2><p>Positive balances are owed to members.</p></div><button className="button secondary" onClick={() => openForm("member")}>+ Add member</button></div>
                {group.members.length === 0 && <p className="empty">No members yet.</p>}
                <ul className="entries">
                  {group.members.map((member) => {
                    const balance = balances.get(member.id) ?? 0;
                    return (
                      <li className="member-row" key={member.id}>
                        <span className="avatar" aria-hidden="true">{initials(member.name)}</span>
                        <span className="entry-title"><strong>{member.name}</strong><small>{balance > 0 ? "Is owed" : balance < 0 ? "Owes" : "Settled"}</small></span>
                        <strong className={balance > 0 ? "positive amount" : balance < 0 ? "negative amount" : "amount"}>{balance > 0 ? "+" : ""}{formatMoney(balance)}</strong>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>
          </>
        )}
      </main>

      {activeForm && (
        <dialog
          ref={(element) => { if (element && !element.open) element.showModal(); }}
          onCancel={(event) => { event.preventDefault(); if (!saving) setActiveForm(null); }}
          aria-labelledby="form-title"
        >
          <h2 id="form-title">{{ group: "Create a group", member: "Add a member", expense: "Record an expense" }[activeForm]}</h2>
          {activeForm !== "group" && <p className="form-context">{group?.name}</p>}
          <form key={activeForm} onSubmit={submit}>
            <fieldset className="fields" disabled={saving}>
              {activeForm !== "expense" ? (
                <label>{activeForm === "group" ? "Group name" : "Member name"}<input name="name" maxLength={80} required autoFocus /></label>
              ) : (
                <>
                  <label>Description<input name="description" placeholder="e.g. Dinner" maxLength={160} required autoFocus /></label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label>Amount (USD)<input name="amount" inputMode="decimal" placeholder="0.00" required /></label>
                    <label>Paid by<select name="payerId" required>{group?.members.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}</select></label>
                  </div>
                  <fieldset className="participants">
                    <legend>Split equally between</legend>
                    {group?.members.map(({ id, name }) => <label key={id}><input type="checkbox" name="participantId" value={id} defaultChecked />{name}</label>)}
                  </fieldset>
                </>
              )}
            </fieldset>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="form-actions">
              <button type="button" className="button secondary" disabled={saving} onClick={() => setActiveForm(null)}>Cancel</button>
              <button className="button primary" disabled={saving}>{saving ? "Saving…" : { group: "Create group", member: "Add member", expense: "Save expense" }[activeForm]}</button>
            </div>
          </form>
        </dialog>
      )}
    </div>
  );
}
