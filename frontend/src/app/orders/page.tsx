"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Edit3, Plus, Printer, Search, Trash2, X } from "lucide-react";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";

interface PrintOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  orderDate: string;
  printType: string;
  printSize: string;
  copies: number;
  pricePerCopy: number;
  totalAmount: number;
  advancePayment: number;
  remainingBalance: number;
  paymentStatus: "PAID" | "PARTIALLY_PAID" | "UNPAID";
  orderStatus: "PENDING" | "PROCESSING" | "READY" | "DELIVERED";
  notes: string | null;
}

interface OrderSummary {
  totalOrders: number;
  totalSales: number;
  pendingPayments: number;
  completedOrders: number;
}

const EMPTY_FORM = {
  customerName: "",
  customerPhone: "",
  orderDate: new Date().toISOString().slice(0, 10),
  printType: "Passport Photo",
  printSize: "3.05x4.05cm",
  copies: 8,
  pricePerCopy: 15,
  advancePayment: 0,
  orderStatus: "PENDING" as "PENDING" | "PROCESSING" | "READY" | "DELIVERED",
  notes: "",
};

function PrintOrdersContent() {
  const sp = useSearchParams();
  const [orders, setOrders] = useState<PrintOrder[]>([]);
  const [summary, setSummary] = useState<OrderSummary>({
    totalOrders: 0,
    totalSales: 0,
    pendingPayments: 0,
    completedOrders: 0,
  });

  const [q, setQ] = useState(sp.get("q") || "");
  const [paymentStatus, setPaymentStatus] = useState("ALL");
  const [orderStatus, setOrderStatus] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState("date_desc");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<PrintOrder | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadOrders = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (paymentStatus !== "ALL") params.set("paymentStatus", paymentStatus);
    if (orderStatus !== "ALL") params.set("orderStatus", orderStatus);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    params.set("sort", sort);

    const res = await fetch(`/api/orders?${params.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setOrders(d.orders || []);
      if (d.summary) setSummary(d.summary);
    }
  }, [q, paymentStatus, orderStatus, from, to, sort]);

  useEffect(() => {
    const t = setTimeout(() => void loadOrders(), 150);
    return () => clearTimeout(t);
  }, [loadOrders]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, orderDate: new Date().toISOString().slice(0, 10) });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (o: PrintOrder) => {
    setEditingId(o.id);
    setForm({
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      orderDate: o.orderDate.slice(0, 10),
      printType: o.printType,
      printSize: o.printSize,
      copies: o.copies,
      pricePerCopy: o.pricePerCopy,
      advancePayment: o.advancePayment,
      orderStatus: o.orderStatus,
      notes: o.notes || "",
    });
    setFormError(null);
    setModalOpen(true);
  };

  const saveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customerName.trim() || form.customerPhone.trim().length < 6) {
      setFormError("Please enter valid customer name and phone number.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const url = editingId ? `/api/orders/${editingId}` : "/api/orders";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save order.");
      setModalOpen(false);
      await loadOrders();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save order.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetch(`/api/orders/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      await loadOrders();
    } finally {
      setDeleting(false);
    }
  };

  const computedTotal = Number((form.copies * form.pricePerCopy).toFixed(2));
  const computedBalance = Math.max(0, Number((computedTotal - form.advancePayment).toFixed(2)));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "var(--accent)" }}>
            BILLING, ADVANCE & DELIVERY TRACKING
          </div>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            Print Order Management
          </h1>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="btn-accent flex min-h-[50px] items-center gap-2 rounded-2xl px-6 text-sm uppercase tracking-wider"
        >
          <Plus className="h-5 w-5" />
          New Print Order
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="studio-card rounded-2xl p-5">
          <div className="text-xs font-bold uppercase text-[var(--text-secondary)]">Total Sales</div>
          <div className="mt-2 font-display text-3xl font-black" style={{ color: "var(--accent)" }}>
            ₹{Math.round(summary.totalSales).toLocaleString("en-IN")}
          </div>
        </div>
        <div className="studio-card rounded-2xl p-5">
          <div className="text-xs font-bold uppercase text-[var(--text-secondary)]">Pending Payments</div>
          <div className="mt-2 font-display text-3xl font-black text-amber-400">
            ₹{Math.round(summary.pendingPayments).toLocaleString("en-IN")}
          </div>
        </div>
        <div className="studio-card rounded-2xl p-5">
          <div className="text-xs font-bold uppercase text-[var(--text-secondary)]">Completed Orders</div>
          <div className="mt-2 font-display text-3xl font-black text-emerald-400">
            {summary.completedOrders}
          </div>
        </div>
        <div className="studio-card rounded-2xl p-5">
          <div className="text-xs font-bold uppercase text-[var(--text-secondary)]">Total Orders</div>
          <div className="mt-2 font-display text-3xl font-black">{summary.totalOrders}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="studio-card flex flex-wrap items-center gap-3 rounded-2xl p-4 text-xs">
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border px-3 py-2" style={{ borderColor: "var(--border-subtle)" }}>
          <Search className="h-4 w-4 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search order #, customer name or phone..."
            className="w-full bg-transparent outline-none"
          />
        </div>
        <select
          value={paymentStatus}
          onChange={(e) => setPaymentStatus(e.target.value)}
          className="rounded-xl border px-3 py-2.5"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        >
          <option value="ALL">All Payments</option>
          <option value="PAID">Paid</option>
          <option value="PARTIALLY_PAID">Partially Paid</option>
          <option value="UNPAID">Unpaid</option>
        </select>
        <select
          value={orderStatus}
          onChange={(e) => setOrderStatus(e.target.value)}
          className="rounded-xl border px-3 py-2.5"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        >
          <option value="ALL">All Delivery Status</option>
          <option value="PENDING">Pending</option>
          <option value="PROCESSING">Processing</option>
          <option value="READY">Ready</option>
          <option value="DELIVERED">Delivered</option>
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="rounded-xl border px-3 py-2.5"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        >
          <option value="date_desc">Newest First</option>
          <option value="date_asc">Oldest First</option>
          <option value="amount_desc">Highest Amount</option>
          <option value="amount_asc">Lowest Amount</option>
        </select>
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="rounded-xl border bg-transparent px-2.5 py-2"
          style={{ borderColor: "var(--border-subtle)" }}
        />
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="rounded-xl border bg-transparent px-2.5 py-2"
          style={{ borderColor: "var(--border-subtle)" }}
        />
      </div>

      {/* Orders Table */}
      <div className="studio-card overflow-x-auto rounded-2xl">
        <table className="w-full text-left text-xs">
          <thead className="border-b text-[11px] uppercase text-[var(--text-secondary)]" style={{ borderColor: "var(--border-subtle)" }}>
            <tr>
              <th className="p-4">Order #</th>
              <th className="p-4">Customer</th>
              <th className="p-4">Print Spec</th>
              <th className="p-4">Total / Advance</th>
              <th className="p-4">Balance</th>
              <th className="p-4">Payment</th>
              <th className="p-4">Delivery</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
            {orders.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-10 text-center text-[var(--text-secondary)]">
                  <Printer className="mx-auto mb-2 h-8 w-8 opacity-40" />
                  No print orders recorded yet. Click <strong>New Print Order</strong> to record one.
                </td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr key={o.id} className="hover:bg-white/[0.02]">
                  <td className="p-4 font-mono font-bold">
                    <div>{o.orderNumber}</div>
                    <div className="text-[10px] font-normal text-[var(--text-secondary)]">
                      {new Date(o.orderDate).toLocaleDateString("en-IN")}
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="font-bold">{o.customerName}</div>
                    <div className="text-[var(--text-secondary)]">{o.customerPhone}</div>
                  </td>
                  <td className="p-4">
                    <div className="font-semibold">{o.printType}</div>
                    <div className="text-[var(--text-secondary)]">
                      {o.copies} × {o.printSize} @ ₹{o.pricePerCopy}
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="font-bold">₹{o.totalAmount}</div>
                    <div className="text-[var(--text-secondary)]">Adv: ₹{o.advancePayment}</div>
                  </td>
                  <td className="p-4 font-bold text-amber-400">₹{o.remainingBalance}</td>
                  <td className="p-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                        o.paymentStatus === "PAID"
                          ? "bg-emerald-500/15 text-emerald-400"
                          : o.paymentStatus === "PARTIALLY_PAID"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-red-500/15 text-red-400"
                      }`}
                    >
                      {o.paymentStatus.replace("_", " ")}
                    </span>
                  </td>
                  <td className="p-4">
                    <span className="rounded-lg border px-2.5 py-1 text-[10px] font-bold" style={{ borderColor: "var(--border-subtle)" }}>
                      {o.orderStatus}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(o)}
                        className="rounded-lg border p-2 hover:border-[var(--accent)]"
                        style={{ borderColor: "var(--border-subtle)" }}
                        title="Edit order"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(o)}
                        className="rounded-lg border border-red-500/30 p-2 text-red-400 hover:bg-red-500/10"
                        title="Delete order"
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

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={saveOrder}
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border p-6 shadow-2xl space-y-4"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">
                {editingId ? "Edit Print Order" : "Create Print Order"}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-[var(--text-secondary)]" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <label className="space-y-1">
                <span className="font-semibold">Customer Name *</span>
                <input
                  required
                  type="text"
                  value={form.customerName}
                  onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                  className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Phone Number *</span>
                <input
                  required
                  type="text"
                  value={form.customerPhone}
                  onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                  className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Order Date</span>
                <input
                  type="date"
                  value={form.orderDate}
                  onChange={(e) => setForm({ ...form, orderDate: e.target.value })}
                  className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Print Type</span>
                <select
                  value={form.printType}
                  onChange={(e) => setForm({ ...form, printType: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2.5"
                  style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
                >
                  <option>Passport Photo</option>
                  <option>White Background Passport</option>
                  <option>Multiple Sheet Print</option>
                  <option>Photo Cleanup & Print</option>
                  <option>Frame / Custom Print</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Print Size</span>
                <select
                  value={form.printSize}
                  onChange={(e) => setForm({ ...form, printSize: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2.5"
                  style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
                >
                  <option>3.05x4.05cm</option>
                  <option>4x6 inch</option>
                  <option>A4 Sheet</option>
                  <option>5x7 inch</option>
                  <option>8x10 inch</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Order Status</span>
                <select
                  value={form.orderStatus}
                  onChange={(e) =>
                    setForm({ ...form, orderStatus: e.target.value as PrintOrder["orderStatus"] })
                  }
                  className="w-full rounded-xl border px-3 py-2.5"
                  style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
                >
                  <option value="PENDING">Pending</option>
                  <option value="PROCESSING">Processing</option>
                  <option value="READY">Ready</option>
                  <option value="DELIVERED">Delivered</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Copies</span>
                <input
                  type="number"
                  min={1}
                  value={form.copies}
                  onChange={(e) => setForm({ ...form, copies: Number(e.target.value) || 1 })}
                  className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Price per Copy (₹)</span>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={form.pricePerCopy}
                  onChange={(e) => setForm({ ...form, pricePerCopy: Number(e.target.value) || 0 })}
                  className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Advance Paid (₹)</span>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={form.advancePayment}
                  onChange={(e) => setForm({ ...form, advancePayment: Number(e.target.value) || 0 })}
                  className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </label>
              <div className="flex flex-col justify-center rounded-xl border px-3 py-2" style={{ borderColor: "var(--border-subtle)" }}>
                <div>Total: <strong>₹{computedTotal}</strong></div>
                <div className="text-amber-400">Balance: <strong>₹{computedBalance}</strong></div>
              </div>
              <label className="col-span-full space-y-1">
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

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] rounded-xl border px-4 text-xs font-bold"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn-accent min-h-[44px] rounded-xl px-6 text-xs uppercase tracking-wider"
              >
                {saving ? "Saving..." : editingId ? "Update Order" : "Create Order"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title="Delete Print Order?"
        description={`Delete order ${deleteTarget?.orderNumber} for ${deleteTarget?.customerName}? This permanently removes the order record.`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

export default function PrintOrdersPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-[var(--text-secondary)]">Loading Print Orders...</div>}>
      <PrintOrdersContent />
    </Suspense>
  );
}
