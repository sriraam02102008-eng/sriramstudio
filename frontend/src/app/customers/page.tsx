"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Edit3, Eye, Plus, Search, Trash2, Users, X } from "lucide-react";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";

interface CustomerRow {
  id: string;
  name: string;
  phone: string;
  address: string | null;
  notes: string | null;
  registrationDate: string;
  totalOrders: number;
  totalSpending: number;
  pendingBalance: number;
  totalPhotos: number;
  printOrders: Array<{
    id: string;
    orderNumber: string;
    printType: string;
    totalAmount: number;
    orderStatus: string;
    orderDate: string;
  }>;
}

function CustomersContent() {
  const sp = useSearchParams();
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [q, setQ] = useState(sp.get("q") || "");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRow | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", address: "", notes: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [detailCustomer, setDetailCustomer] = useState<CustomerRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadCustomers = useCallback(async () => {
    const res = await fetch(`/api/customers?q=${encodeURIComponent(q.trim())}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setCustomers(d.customers || []);
    }
  }, [q]);

  useEffect(() => {
    const t = setTimeout(() => void loadCustomers(), 150);
    return () => clearTimeout(t);
  }, [loadCustomers]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: "", phone: "", address: "", notes: "" });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (c: CustomerRow) => {
    setEditing(c);
    setForm({
      name: c.name,
      phone: c.phone,
      address: c.address || "",
      notes: c.notes || "",
    });
    setFormError(null);
    setModalOpen(true);
  };

  const saveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const url = editing ? `/api/customers/${editing.id}` : "/api/customers";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save customer.");
      setModalOpen(false);
      await loadCustomers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save customer.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetch(`/api/customers/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      await loadCustomers();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "var(--accent)" }}>
            CLIENT DIRECTORY & ORDER HISTORY
          </div>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            Customer Management
          </h1>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="btn-accent flex min-h-[50px] items-center gap-2 rounded-2xl px-6 text-sm uppercase tracking-wider"
        >
          <Plus className="h-5 w-5" />
          Add Customer
        </button>
      </div>

      <div className="studio-card flex items-center gap-2 rounded-2xl px-4 py-3 text-xs">
        <Search className="h-4 w-4 text-[var(--text-secondary)]" />
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search customer by name, mobile number, or address..."
          className="w-full bg-transparent outline-none"
        />
      </div>

      <div className="studio-card overflow-x-auto rounded-2xl">
        <table className="w-full text-left text-xs">
          <thead className="border-b text-[11px] uppercase text-[var(--text-secondary)]" style={{ borderColor: "var(--border-subtle)" }}>
            <tr>
              <th className="p-4">Customer</th>
              <th className="p-4">Address</th>
              <th className="p-4">Registered</th>
              <th className="p-4">Orders</th>
              <th className="p-4">Photos</th>
              <th className="p-4">Total Spending</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
            {customers.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-10 text-center text-[var(--text-secondary)]">
                  <Users className="mx-auto mb-2 h-8 w-8 opacity-40" />
                  No customers found. Add a customer or tag a phone number while processing photos.
                </td>
              </tr>
            ) : (
              customers.map((c) => (
                <tr key={c.id} className="hover:bg-white/[0.02]">
                  <td className="p-4">
                    <div className="font-bold">{c.name}</div>
                    <div className="text-[var(--text-secondary)]">{c.phone}</div>
                  </td>
                  <td className="p-4 text-[var(--text-secondary)]">{c.address || "—"}</td>
                  <td className="p-4 text-[var(--text-secondary)]">
                    {new Date(c.registrationDate).toLocaleDateString("en-IN")}
                  </td>
                  <td className="p-4 font-bold">{c.totalOrders}</td>
                  <td className="p-4 font-bold">{c.totalPhotos}</td>
                  <td className="p-4 font-bold" style={{ color: "var(--accent)" }}>
                    ₹{Math.round(c.totalSpending).toLocaleString("en-IN")}
                  </td>
                  <td className="p-4 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailCustomer(c)}
                        className="rounded-lg border p-2 hover:border-[var(--accent)]"
                        style={{ borderColor: "var(--border-subtle)" }}
                        title="View order history"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="rounded-lg border p-2 hover:border-[var(--accent)]"
                        style={{ borderColor: "var(--border-subtle)" }}
                        title="Edit customer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        className="rounded-lg border border-red-500/30 p-2 text-red-400 hover:bg-red-500/10"
                        title="Delete customer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add/Edit Customer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={saveCustomer}
            className="w-full max-w-md rounded-2xl border p-6 shadow-2xl space-y-4"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">
                {editing ? "Edit Customer" : "Add Customer"}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-[var(--text-secondary)]" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold">Customer Name *</span>
                <input
                  required
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Phone Number *</span>
                <input
                  required
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Address (Optional)</span>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Notes</span>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-xl border bg-transparent px-3 py-2"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </label>
            </div>
            {formError && <p className="text-xs text-red-400">{formError}</p>}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] rounded-xl border px-4 text-xs font-bold"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn-accent min-h-[44px] rounded-xl px-6 text-xs uppercase">
                {saving ? "Saving..." : "Save Customer"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Customer History Drawer */}
      {detailCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div
            className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl border p-6 shadow-2xl space-y-4"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold">{detailCustomer.name}</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {detailCustomer.phone} {detailCustomer.address ? `• ${detailCustomer.address}` : ""}
                </p>
              </div>
              <button type="button" onClick={() => setDetailCustomer(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border p-3" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="text-[var(--text-secondary)]">Orders</div>
                <div className="mt-1 font-display text-xl font-bold">{detailCustomer.totalOrders}</div>
              </div>
              <div className="rounded-xl border p-3" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="text-[var(--text-secondary)]">Total Spending</div>
                <div className="mt-1 font-display text-xl font-bold" style={{ color: "var(--accent)" }}>
                  ₹{detailCustomer.totalSpending}
                </div>
              </div>
              <div className="rounded-xl border p-3" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="text-[var(--text-secondary)]">Pending</div>
                <div className="mt-1 font-display text-xl font-bold text-amber-400">
                  ₹{detailCustomer.pendingBalance}
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase text-[var(--text-secondary)]">Order History</div>
              {detailCustomer.printOrders.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">No print orders yet.</p>
              ) : (
                detailCustomer.printOrders.map((o) => (
                  <div key={o.id} className="flex items-center justify-between rounded-xl border p-3 text-xs" style={{ borderColor: "var(--border-subtle)" }}>
                    <div>
                      <div className="font-bold">{o.orderNumber} — {o.printType}</div>
                      <div className="text-[var(--text-secondary)]">{new Date(o.orderDate).toLocaleDateString("en-IN")}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold">₹{o.totalAmount}</div>
                      <div className="text-[11px] text-[var(--text-secondary)]">{o.orderStatus}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title="Delete Customer?"
        description={`Remove customer ${deleteTarget?.name} (${deleteTarget?.phone})? Existing photo history records are preserved safely without losing files.`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

export default function CustomersPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-[var(--text-secondary)]">Loading Customers...</div>}>
      <CustomersContent />
    </Suspense>
  );
}
