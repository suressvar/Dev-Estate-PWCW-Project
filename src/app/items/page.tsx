"use client";
import { errorMessage as getErrorMessage } from "@/lib/errors";

import { StatCard } from "@/components/ui/stat-card";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import { ContentCard } from "@/components/ui/content-card";
import { CropItem, PlotItem } from "@/lib/db-storage";
import { OperationItem } from "@/lib/operation-items-data";
import {
  AlertCircle,
  Boxes,
  Check,
    Copy,
  Edit2,
    LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sprout,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";

export default function PlotOperationItemsPage() {
  const [items, setItems] = useState<OperationItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [stats, setStats] = useState({
    totalItems: 0,
    codedItems: 0,
    uncodedItems: 0,
    activeItems: 0,
    categoriesCount: 0,
    totalStockValuation: 0,
  });
  const [plots, setPlots] = useState<PlotItem[]>([]);
  const [crops, setCrops] = useState<CropItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters & Views
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [viewMode, setViewMode] = useState<"cards" | "table">("table");

  // Modals
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [showAssignCodeModal, setShowAssignCodeModal] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<OperationItem | null>(null);
  const [targetItemForCode, setTargetItemForCode] = useState<OperationItem | null>(null);

  // Form state for Add / Edit Item
  const [itemForm, setItemForm] = useState<{
    itemCode: string;
    name: string;
    category: string;
    unit: string;
    defaultRate: string;
    minStockAlert: string;
    currentStock: string;
    status: "ACTIVE" | "INACTIVE";
    description: string;
    plotId: string;
    cropActivityId: string;
  }>({
    itemCode: "",
    name: "",
    category: "Fertilizer & Nutrition",
    unit: "KG",
    defaultRate: "",
    minStockAlert: "5",
    currentStock: "0",
    status: "ACTIVE",
    description: "",
    plotId: "",
    cropActivityId: "",
  });

  // State for Code Assignment Modal
  const [assignCodeValue, setAssignCodeValue] = useState<string>("");
  const [codeError, setCodeError] = useState<string>("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [formError, setFormError] = useState<string>("");
  const [showNewCategoryInput, setShowNewCategoryInput] = useState<boolean>(false);
  const [newCategoryName, setNewCategoryName] = useState<string>("");
  const [showCategoryManager, setShowCategoryManager] = useState<boolean>(false);
  const [managerCategoryInput, setManagerCategoryInput] = useState<string>("");
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [editingCategoryValue, setEditingCategoryValue] = useState<string>("");

  const handleUpdateItemCategory = async (oldCategory: string, newCategory: string) => {
    const trimmed = newCategory.trim();
    if (!trimmed || trimmed === oldCategory) {
      setEditingCategory(null);
      return;
    }
    try {
      const res = await fetch("/api/operation-item-categories", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldCategory, newCategory: trimmed }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.categories)) {
        setCategories(data.categories);
        setItems((prev) => prev.map((it) => (it.category === oldCategory ? { ...it, category: trimmed } : it)));
        if (selectedCategory === oldCategory) setSelectedCategory(trimmed);
        if (itemForm.category === oldCategory) setItemForm((prev) => ({ ...prev, category: trimmed }));
        setEditingCategory(null);
        setEditingCategoryValue("");
      } else {
        setFormError(data.error || "Unable to rename category.");
      }
    } catch {
      setFormError("Unable to rename category.");
    }
  };

  const handleDeleteItemCategory = async (cat: string) => {
    if (!confirm(`Are you sure you want to delete category "${cat}"?`)) return;
    try {
      const res = await fetch(`/api/operation-item-categories?category=${encodeURIComponent(cat)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.categories)) {
        setCategories(data.categories);
        if (selectedCategory === cat) setSelectedCategory("ALL");
      }
    } catch {
      setFormError("Unable to delete category.");
    }
  };

  const handleCreateItemCategory = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      const res = await fetch("/api/operation-item-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: trimmed }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.categories)) {
        setCategories(data.categories);
        setItemForm((prev) => ({ ...prev, category: trimmed }));
        setNewCategoryName("");
        setShowNewCategoryInput(false);
        if (!editingItem) {
          const next = await handleAutoGenerateCode(trimmed);
          if (next) setItemForm((prev) => ({ ...prev, category: trimmed, itemCode: next }));
        }
      } else {
        setFormError(data.error || "Unable to create category.");
      }
    } catch {
      setFormError("Unable to create category.");
    }
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [itemsRes, plotsRes, cropsRes] = await Promise.all([
        fetch("/api/operation-items"),
        fetch("/api/plots"),
        fetch("/api/crops"),
      ]);

      const itemsData = await itemsRes.json();
      const plotsData = await plotsRes.json();
      const cropsData = await cropsRes.json();

      if (itemsData.success) {
        setItems(itemsData.items || []);
        if (itemsData.stats) setStats(itemsData.stats);
        if (itemsData.categories) setCategories(itemsData.categories);
      }

      setPlots(Array.isArray(plotsData) ? plotsData : []);
      setCrops(Array.isArray(cropsData) ? cropsData : []);
    } catch (err) {
      console.error("Failed to fetch plot items data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let dispose: void | (() => void);
    const pending = setTimeout(() => {
      dispose = (() => {
        fetchData();
      })();
    }, 0);
    return () => { clearTimeout(pending); if (typeof dispose === 'function') dispose(); };
  }, [fetchData]);

  // Auto-generate code helper
  const handleAutoGenerateCode = async (cat: string) => {
    try {
      const res = await fetch(`/api/operation-items?nextCodeFor=${encodeURIComponent(cat)}`);
      const data = await res.json();
      if (data.success && data.nextCode) {
        return data.nextCode;
      }
    } catch (e) {
      console.error(e);
    }
    return "";
  };

  const openCreateModal = async () => {
    const defaultCat = "Fertilizer & Nutrition";
    const nextCode = await handleAutoGenerateCode(defaultCat);
    setItemForm({
      itemCode: nextCode,
      name: "",
      category: defaultCat,
      unit: "KG",
      defaultRate: "",
      minStockAlert: "5",
      currentStock: "0",
      status: "ACTIVE",
      description: "",
      plotId: "",
      cropActivityId: "",
    });
    setEditingItem(null);
    setFormError("");
    setShowAddModal(true);
  };

  const openEditModal = (item: OperationItem) => {
    setEditingItem(item);
    setItemForm({
      itemCode: item.itemCode,
      name: item.name,
      category: item.category,
      unit: item.unit,
      defaultRate: item.defaultRate !== undefined ? String(item.defaultRate) : "",
      minStockAlert: item.minStockAlert !== undefined ? String(item.minStockAlert) : "5",
      currentStock: item.currentStock !== undefined ? String(item.currentStock) : "0",
      status: item.status,
      description: item.description || "",
      plotId: item.plotId || "",
      cropActivityId: item.cropActivityId || "",
    });
    setFormError("");
    setShowAddModal(true);
  };

  const openAssignCodeModal = async (item: OperationItem) => {
    setTargetItemForCode(item);
    setAssignCodeValue(item.itemCode || "");
    setCodeError("");
    setShowAssignCodeModal(true);
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  // Submit Add / Edit Item
  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!itemForm.name.trim()) {
      setFormError("Item name is required.");
      return;
    }

    if (!itemForm.itemCode.trim()) {
      setFormError("Item code is required.");
      return;
    }

    const selectedPlot = plots.find((p) => p.id === itemForm.plotId);
    const selectedCrop = crops.find((c) => c.id === itemForm.cropActivityId);

    const payload = {
      itemCode: itemForm.itemCode.trim().toUpperCase(),
      name: itemForm.name.trim(),
      category: itemForm.category,
      unit: itemForm.unit,
      defaultRate: itemForm.defaultRate ? parseFloat(itemForm.defaultRate) : 0,
      minStockAlert: itemForm.minStockAlert ? parseFloat(itemForm.minStockAlert) : 5,
      currentStock: itemForm.currentStock ? parseFloat(itemForm.currentStock) : 0,
      status: itemForm.status,
      description: itemForm.description.trim(),
      plotId: itemForm.plotId || undefined,
      plotName: selectedPlot?.name || undefined,
      cropActivityId: itemForm.cropActivityId || undefined,
      cropActivityName: selectedCrop?.name || undefined,
    };

    try {
      let res;
      if (editingItem) {
        res = await fetch(`/api/operation-items/${editingItem.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        res = await fetch("/api/operation-items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }

      const data = await res.json();
      if (!data.success) {
        setFormError(data.error || "Failed to save item.");
        return;
      }

      setShowAddModal(false);
      setEditingItem(null);
      fetchData();
    } catch (err) {
      setFormError(getErrorMessage(err) || "An unexpected error occurred.");
    }
  };

  // Submit Code Assignment
  const handleSaveAssignedCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetItemForCode) return;
    setCodeError("");

    const trimmed = assignCodeValue.trim().toUpperCase();
    if (!trimmed) {
      setCodeError("Item code cannot be empty.");
      return;
    }

    try {
      const res = await fetch("/api/operation-items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign_code",
          id: targetItemForCode.id,
          itemCode: trimmed,
        }),
      });

      const data = await res.json();
      if (!data.success) {
        setCodeError(data.error || "Failed to assign item code.");
        return;
      }

      setShowAssignCodeModal(false);
      setTargetItemForCode(null);
      fetchData();
    } catch (err) {
      setCodeError(getErrorMessage(err) || "An unexpected error occurred.");
    }
  };

  // Delete Item
  const handleDeleteItem = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete "${name}"? This cannot be undone.`)) {
      return;
    }

    try {
      const res = await fetch(`/api/operation-items/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        fetchData();
      } else {
        alert(data.error || "Failed to delete item.");
      }
    } catch (err) {
      console.error(err);
      alert("Error deleting item.");
    }
  };

  // Filter items in memory
  const filteredItems = items.filter((item) => {
    if (selectedCategory !== "ALL" && item.category !== selectedCategory) return false;
    if (selectedStatus !== "ALL" && item.status !== selectedStatus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const codeMatch = item.itemCode.toLowerCase().includes(q);
      const nameMatch = item.name.toLowerCase().includes(q);
      const descMatch = item.description?.toLowerCase().includes(q);
      const catMatch = item.category.toLowerCase().includes(q);
      const plotMatch = item.plotName?.toLowerCase().includes(q);
      if (!codeMatch && !nameMatch && !descMatch && !catMatch && !plotMatch) return false;
    }
    return true;
  });

  return (
    <PageContainer>
      {/* Page Header */}
      <PageHeader
        title="Plot Operations — Items Master"
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Plot Operations", href: "/items" },
          { label: "Items Master" },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowCategoryManager(true)}
              className="px-3 py-2 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Manage Item Categories"
            >
              <Tag className="w-3.5 h-3.5 text-estate-primary" />
              Categories
            </button>
            <button
              onClick={() => fetchData()}
              className="p-2 border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
              title="Reload Items"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-estate-primary" : ""}`} />
            </button>
            <button
              onClick={openCreateModal}
              className="px-4 py-2 bg-estate-primary hover:bg-estate-primary-hover text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Item</span>
            </button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          variant="blue"
          title="Total Registered Items"
          value={stats.totalItems.toString()}
          subtitle="Operational supplies & inputs"
        />
        <StatCard
          variant="cyan"
          title="Assigned Item Codes"
          value={stats.codedItems.toString()}
          subtitle="Unique operational SKU codes"
        />
        <StatCard
          variant="emerald"
          title="Active Farm Items"
          value={stats.activeItems.toString()}
          subtitle="Ready for field application"
        />
        <StatCard
          variant="violet"
          title="Supply Categories"
          value={stats.categoriesCount.toString()}
          subtitle="Fertilizers, seeds, diesel & tools"
        />
      </div>

      {/* Filters & View Switcher */}
      <ContentCard noPadding>
        <div className="p-4 flex flex-col md:flex-row gap-3 items-center justify-between border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto flex-1">
            {/* Search */}
            <div className="relative min-w-[240px] flex-1 md:flex-none">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search code (e.g. FERT-001), item name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-estate-primary focus:bg-white transition-colors"
              />
            </div>

            {/* Category Filter */}
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-medium focus:outline-none focus:border-estate-primary"
            >
              <option value="ALL">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-medium focus:outline-none focus:border-estate-primary"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          {/* View Toggle */}
          <div className="flex items-center gap-3 self-end md:self-center">
            <div className="text-xs text-slate-500 font-medium">
              Items: <span className="font-semibold text-slate-900">{filteredItems.length}</span>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-100">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === "table"
                    ? "bg-white text-estate-primary shadow-xs"
                    : "text-slate-500 hover:text-slate-900"
                }`}
                title="Table View"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === "cards"
                    ? "bg-white text-estate-primary shadow-xs"
                    : "text-slate-500 hover:text-slate-900"
                }`}
                title="Cards View"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* View content */}
        {viewMode === "cards" ? (
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs hover:border-slate-300 transition-all flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded text-[11px] font-mono font-bold">
                      <Tag className="w-3 h-3 text-emerald-600" />
                      {item.itemCode}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        item.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <h3 className="font-bold text-sm text-slate-900">{item.name}</h3>
                  <div className="text-[11px] text-slate-500 font-medium mt-0.5">{item.category}</div>

                  {item.description && (
                    <p className="text-xs text-slate-500 line-clamp-2 mt-2 leading-relaxed">
                      {item.description}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-slate-100 text-[11px]">
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase font-semibold">Unit</span>
                      <div className="font-medium text-slate-800">{item.unit}</div>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase font-semibold">Default Rate</span>
                      <div className="font-mono font-bold text-slate-900">
                        {item.defaultRate ? `₹${item.defaultRate.toLocaleString()}` : "—"}
                      </div>
                    </div>
                  </div>

                  {(item.plotName || item.cropActivityName) && (
                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <Sprout className="w-3 h-3 text-estate-primary" />
                      <span className="truncate">
                        {item.plotName || "All Plots"} {item.cropActivityName ? `• ${item.cropActivityName}` : ""}
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openAssignCodeModal(item)}
                    className="flex-1 py-1.5 px-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                  >
                    <Tag className="w-3.5 h-3.5" />
                    <span>Assign Code</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                    title="Edit Item"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteItem(item.id, item.name)}
                    className="p-1.5 border border-slate-200 rounded-lg hover:bg-red-50 text-slate-500 hover:text-red-700 transition-colors cursor-pointer"
                    title="Delete Item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs erp-table">
              <thead>
                <tr>
                  <th className="p-3">Item Code</th>
                  <th className="p-3">Item Name</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Unit</th>
                  <th className="p-3 text-right">Default Rate</th>
                  <th className="p-3">Associated Plot / Crop</th>
                  <th className="p-3 text-center">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-12 text-slate-400">
                      <Boxes className="w-9 h-9 mx-auto text-slate-300 mb-2 stroke-[1.5]" />
                      <p className="font-semibold text-sm text-slate-700">No operational items found</p>
                      <p className="text-xs text-slate-400 mt-1">
                        Try changing your filters or click &ldquo;Add New Item&rdquo; to register one.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-md font-mono text-[11px] font-bold">
                          <span>{item.itemCode}</span>
                          <button
                            onClick={() => handleCopyCode(item.itemCode)}
                            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
                            title="Copy Code"
                          >
                            {copiedCode === item.itemCode ? (
                              <Check className="w-3 h-3 text-emerald-700" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="p-3 font-semibold text-slate-900">
                        <div>{item.name}</div>
                        {item.description && (
                          <div className="text-[11px] text-slate-400 max-w-xs truncate font-normal">
                            {item.description}
                          </div>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap text-slate-600 font-medium">{item.category}</td>
                      <td className="p-3 whitespace-nowrap font-mono text-slate-700">{item.unit}</td>
                      <td className="p-3 text-right whitespace-nowrap font-bold text-slate-900 font-mono">
                        {item.defaultRate ? `₹${item.defaultRate.toLocaleString()}` : "—"}
                      </td>
                      <td className="p-3 whitespace-nowrap text-slate-600">
                        {item.plotName || item.cropActivityName ? (
                          <span className="text-[11px]">
                            {item.plotName || "All Plots"} {item.cropActivityName ? `• ${item.cropActivityName}` : ""}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Estate-wide</span>
                        )}
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            item.status === "ACTIVE"
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : "bg-slate-100 text-slate-600 border border-slate-200"
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="p-3 text-right whitespace-nowrap space-x-1">
                        <button
                          onClick={() => openAssignCodeModal(item)}
                          className="px-2 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-md transition-colors cursor-pointer"
                          title="Assign or Change Item Code"
                        >
                          Code
                        </button>
                        <button
                          onClick={() => openEditModal(item)}
                          className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-slate-900 rounded-md transition-colors cursor-pointer inline-block"
                          title="Edit Item"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteItem(item.id, item.name)}
                          className="p-1.5 hover:bg-red-50 text-slate-500 hover:text-red-700 rounded-md transition-colors cursor-pointer inline-block"
                          title="Delete Item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </ContentCard>

      {/* MODAL 1: ADD / EDIT ITEM */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Boxes className="w-4 h-4 text-estate-primary" />
                  {editingItem ? "Edit Operational Item" : "Register New Plot Operation Item"}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Define item details, assign SKU code, and associate with plot activities
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Item Code (with Auto-Generate Button) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700">
                    Item Code (SKU) <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = await handleAutoGenerateCode(itemForm.category);
                      if (next) setItemForm((prev) => ({ ...prev, itemCode: next }));
                    }}
                    className="text-[11px] text-estate-primary hover:text-estate-primary-hover font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" /> Auto-Generate Code
                  </button>
                </div>
                <div className="relative">
                  <Tag className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    required
                    placeholder="e.g. FERT-001, DIES-002, SEED-001"
                    value={itemForm.itemCode}
                    onChange={(e) =>
                      setItemForm((prev) => ({
                        ...prev,
                        itemCode: e.target.value.toUpperCase(),
                      }))
                    }
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono font-bold focus:outline-none focus:border-estate-primary uppercase text-xs"
                  />
                </div>
                <p className="text-[10px] text-slate-400">
                  Unique identifier used across farm store, logs, and purchase vouchers.
                </p>
              </div>

              {/* Item Name */}
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">
                  Item Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Urea 46% N, High Speed Diesel, Hybrid Maize Seeds"
                  value={itemForm.name}
                  onChange={(e) => setItemForm((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-estate-primary text-xs font-medium"
                />
              </div>

              {/* Category & Unit */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-slate-700">Category</label>
                    <button
                      type="button"
                      onClick={() => setShowNewCategoryInput((v) => !v)}
                      className="text-[11px] font-semibold text-emerald-700 hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      {showNewCategoryInput ? "Select Existing" : "New Category"}
                    </button>
                  </div>
                  {!showNewCategoryInput ? (
                    <select
                      value={itemForm.category}
                      onChange={async (e) => {
                        if (e.target.value === "__NEW__") {
                          setShowNewCategoryInput(true);
                          return;
                        }
                        const newCat = e.target.value;
                        setItemForm((prev) => ({ ...prev, category: newCat }));
                        if (!editingItem) {
                          const next = await handleAutoGenerateCode(newCat);
                          if (next) setItemForm((prev) => ({ ...prev, category: newCat, itemCode: next }));
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-estate-primary text-xs font-medium"
                    >
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                      <option value="__NEW__">+ Create New Category...</option>
                    </select>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        autoFocus
                        placeholder="Category name..."
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleCreateItemCategory(newCategoryName);
                          }
                        }}
                        className="flex-1 min-w-0 px-2.5 py-2 bg-white border border-emerald-500 rounded-lg text-slate-900 text-xs focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleCreateItemCategory(newCategoryName)}
                        className="px-2.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-700">Unit of Measure</label>
                  <select
                    value={itemForm.unit}
                    onChange={(e) => setItemForm((prev) => ({ ...prev, unit: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-estate-primary text-xs font-medium"
                  >
                    <option value="KG">KG (Kilograms)</option>
                    <option value="Litres">Litres</option>
                    <option value="Bags">Bags</option>
                    <option value="Pieces">Pieces</option>
                    <option value="Bundles">Bundles</option>
                    <option value="Boxes">Boxes</option>
                    <option value="Packets">Packets</option>
                    <option value="Grams">Grams</option>
                    <option value="Dose">Dose</option>
                    <option value="Units">Units</option>
                  </select>
                </div>
              </div>

              {/* Default Rate & Min Stock Alert */}
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-700">Default Rate (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={itemForm.defaultRate}
                    onChange={(e) =>
                      setItemForm((prev) => ({ ...prev, defaultRate: e.target.value }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono focus:outline-none focus:border-estate-primary text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-700">Min Stock Alert</label>
                  <input
                    type="number"
                    placeholder="5"
                    value={itemForm.minStockAlert}
                    onChange={(e) =>
                      setItemForm((prev) => ({ ...prev, minStockAlert: e.target.value }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono focus:outline-none focus:border-estate-primary text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-700">Status</label>
                  <select
                    value={itemForm.status}
                    onChange={(e) =>
                      setItemForm((prev) => ({
                        ...prev,
                        status: e.target.value as "ACTIVE" | "INACTIVE",
                      }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-estate-primary text-xs font-semibold"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>

              {/* Optional Plot / Crop Link */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-700">Default Plot Link (Optional)</label>
                  <select
                    value={itemForm.plotId}
                    onChange={(e) => setItemForm((prev) => ({ ...prev, plotId: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-estate-primary text-xs font-medium"
                  >
                    <option value="">-- Estate-Wide / Unlinked --</option>
                    {plots.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-700">Default Crop Activity (Optional)</label>
                  <select
                    value={itemForm.cropActivityId}
                    onChange={(e) =>
                      setItemForm((prev) => ({ ...prev, cropActivityId: e.target.value }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-estate-primary text-xs font-medium"
                  >
                    <option value="">-- All Crops / None --</option>
                    {crops.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Description & Specifications</label>
                <textarea
                  rows={2}
                  placeholder="Application details, dosage, technical specifications..."
                  value={itemForm.description}
                  onChange={(e) =>
                    setItemForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-estate-primary text-xs"
                />
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-estate-primary hover:bg-estate-primary-hover text-white text-xs font-semibold shadow-xs cursor-pointer transition-colors"
                >
                  {editingItem ? "Update Item" : "Create Item & Assign Code"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ASSIGN ITEM CODE MODAL */}
      {showAssignCodeModal && targetItemForCode && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Tag className="w-4 h-4 text-estate-primary" />
                  Assign / Change Item Code
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Update the unique SKU code for this operational item
                </p>
              </div>
              <button
                onClick={() => setShowAssignCodeModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAssignedCode} className="p-5 space-y-4 text-xs">
              {codeError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{codeError}</span>
                </div>
              )}

              {/* Item Info Box */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                <div className="text-xs font-bold text-slate-900">{targetItemForCode.name}</div>
                <div className="text-[11px] text-slate-500">
                  Category: <span className="font-medium text-slate-800">{targetItemForCode.category}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Current Code:{" "}
                  <span className="font-mono font-bold text-estate-primary">
                    {targetItemForCode.itemCode}
                  </span>
                </div>
              </div>

              {/* New Item Code Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700">
                    New Item Code <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = await handleAutoGenerateCode(targetItemForCode.category);
                      if (next) setAssignCodeValue(next);
                    }}
                    className="text-[11px] text-estate-primary hover:text-estate-primary-hover font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" /> Auto-Generate
                  </button>
                </div>
                <div className="relative">
                  <Tag className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={assignCodeValue}
                    onChange={(e) => setAssignCodeValue(e.target.value.toUpperCase())}
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono font-bold focus:outline-none focus:border-estate-primary uppercase text-xs"
                    placeholder="e.g. FERT-001"
                  />
                </div>
              </div>

              {/* Quick Prefix Buttons */}
              <div className="space-y-1.5">
                <label className="block text-[10px] uppercase font-bold text-slate-400">
                  Standard Category Prefixes
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "FERT-", name: "Fertilizer" },
                    { label: "DIES-", name: "Diesel" },
                    { label: "PEST-", name: "Pesticide" },
                    { label: "SEED-", name: "Seeds" },
                    { label: "TOOL-", name: "Tools" },
                    { label: "SPAR-", name: "Spares" },
                    { label: "IRR-", name: "Irrigation" },
                  ].map((pfx) => (
                    <button
                      key={pfx.label}
                      type="button"
                      onClick={() => setAssignCodeValue(pfx.label)}
                      className="px-2 py-1 text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-md font-mono cursor-pointer transition-colors"
                      title={pfx.name}
                    >
                      {pfx.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAssignCodeModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-estate-primary hover:bg-estate-primary-hover text-white text-xs font-semibold shadow-xs cursor-pointer transition-colors"
                >
                  Confirm & Assign Code
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Operation Item Categories Manager Modal */}
      {showCategoryManager && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Tag className="w-4 h-4 text-estate-primary" />
                Manage Item Categories
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowCategoryManager(false);
                  setEditingCategory(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!managerCategoryInput.trim()) return;
                await handleCreateItemCategory(managerCategoryInput);
                setManagerCategoryInput("");
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                required
                placeholder="New item category..."
                value={managerCategoryInput}
                onChange={(e) => setManagerCategoryInput(e.target.value)}
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-medium text-slate-900"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-estate-primary hover:bg-estate-primary-hover text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </form>

            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              {categories.map((cat) => (
                <div
                  key={cat}
                  className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 text-xs"
                >
                  {editingCategory === cat ? (
                    <div className="flex items-center gap-1.5 flex-1">
                      <input
                        type="text"
                        autoFocus
                        value={editingCategoryValue}
                        onChange={(e) => setEditingCategoryValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleUpdateItemCategory(cat, editingCategoryValue);
                          } else if (e.key === "Escape") {
                            setEditingCategory(null);
                          }
                        }}
                        className="flex-1 px-2 py-1 bg-white border border-estate-primary rounded text-xs font-semibold text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdateItemCategory(cat, editingCategoryValue)}
                        className="p-1 text-emerald-700 hover:bg-emerald-100 rounded cursor-pointer"
                        title="Save category"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCategory(null)}
                        className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                        title="Cancel"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="font-semibold text-slate-800">{cat}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCategory(cat);
                            setEditingCategoryValue(cat);
                          }}
                          className="p-1 text-slate-400 hover:text-estate-primary rounded cursor-pointer"
                          title="Edit category"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItemCategory(cat)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                          title="Delete category"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setShowCategoryManager(false);
                  setEditingCategory(null);
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
