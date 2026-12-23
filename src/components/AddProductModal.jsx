import React, { useState } from 'react';
import { X, Loader2, CheckCircle } from 'lucide-react';
import { useProduct } from '../context/ProductContext';

const EMPTY = { category: '', productName: '', sku: '' };
const norm = (v) => String(v || '').trim().toLowerCase();
const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort();
const post = (apiUrl, params) =>
    fetch(apiUrl, { method: 'POST', body: new URLSearchParams(params) }).then(res => res.json());

const AddProductModal = ({ isOpen, onClose }) => {
    const { refreshData, dropdownData } = useProduct();
    const { categories, allData, loading: contextLoading } = dropdownData;

    const [formData, setFormData] = useState(EMPTY);
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [showToast, setShowToast] = useState(false);

    // Name/code suggestions narrow to the typed category when it already exists
    const categoryRows = allData.filter(row => norm(row[0]) === norm(formData.category));
    const rows = categoryRows.length ? categoryRows : allData;
    const nameOptions = uniq(rows.map(row => row[1]));
    const codeOptions = uniq(rows.map(row => row[2]));

    // Picking a known name or code fills the other fields from Product Details
    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => {
            const next = { ...prev, [name]: value };
            const col = name === 'productName' ? 1 : name === 'sku' ? 2 : null;
            const match = col && rows.find(row => norm(row[col]) === norm(value));
            if (match) Object.assign(next, { category: match[0], productName: match[1], sku: match[2] });
            return next;
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        const category = formData.category.trim();
        const productName = formData.productName.trim();
        const sku = formData.sku.trim();
        if (!category || !productName || !sku) {
            setError('Please fill Category, Item Name and Item Code');
            return;
        }

        const apiUrl = import.meta.env.VITE_WEB_API;
        if (!apiUrl) {
            setError('API URL is not configured');
            return;
        }

        setIsSaving(true);
        try {
            // Reuse the existing category spelling so the dropdown doesn't get case duplicates
            const cat = categories.find(c => norm(c) === norm(category)) || category;
            const exists = allData.some(row =>
                norm(row[0]) === norm(cat) && norm(row[1]) === norm(productName) && norm(row[2]) === norm(sku));

            // batchInsert appends as-is; 'insert' would overwrite column B with a serial number
            if (!exists) {
                const res = await post(apiUrl, {
                    action: 'batchInsert',
                    sheetName: import.meta.env.VITE_SHEET_PRODUCT || 'Product Details',
                    rowsData: JSON.stringify([[cat, productName, sku]]),
                });
                if (!res.success) throw new Error(res.error || 'Failed to save to Product Details');
            }

            const now = new Date();
            const p = (n) => String(n).padStart(2, '0');
            const timestamp = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}:${p(now.getMinutes())}:${p(now.getSeconds())}`;
            const res = await post(apiUrl, {
                action: 'insert',
                sheetName: import.meta.env.VITE_SHEET_QR || 'Generated Item QR',
                rowData: JSON.stringify([timestamp, 'Auto-Generated', cat, productName, sku]),
            });
            if (!res.success) throw new Error(res.error || 'Failed to save to Generated Item QR');

            refreshData();
            setFormData(EMPTY);
            setShowToast(true);
            setTimeout(() => {
                setShowToast(false);
                onClose();
            }, 3000);
        } catch (err) {
            console.error('Error saving product:', err);
            setError(err.message || 'Failed to save product. Please try again.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleClose = () => {
        setFormData(EMPTY);
        setError('');
        onClose();
    };

    if (!isOpen) return null;

    const fields = [
        { name: 'category', label: 'Category', options: categories },
        { name: 'productName', label: 'Item Name', options: nameOptions },
        { name: 'sku', label: 'Item Code', options: codeOptions },
    ];

    return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-lg shadow-2xl w-full max-w-md flex flex-col relative">
                {/* Header */}
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-blue-50 to-indigo-50 rounded-t-lg">
                    <h2 className="text-lg font-bold text-gray-800">Add Product</h2>
                    <button
                        onClick={handleClose}
                        className="p-1 hover:bg-white/80 rounded-full transition-colors text-gray-600 hover:text-gray-800"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Content */}
                <div className="p-4">
                    <form id="product-form" onSubmit={handleSubmit} className="space-y-4">
                        {error && (
                            <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg border border-red-100 flex flex-col items-center">
                                {error}
                            </div>
                        )}

                        {fields.map(f => (
                            <div key={f.name}>
                                <label htmlFor={`add-${f.name}`} className="block text-xs font-semibold text-gray-700 mb-1">
                                    {f.label} <span className="text-red-500">*</span>
                                </label>
                                <input
                                    id={`add-${f.name}`}
                                    name={f.name}
                                    list={`add-${f.name}-list`}
                                    value={formData[f.name]}
                                    onChange={handleChange}
                                    disabled={contextLoading}
                                    required
                                    autoComplete="off"
                                    placeholder={contextLoading ? 'Loading...' : `Type or select ${f.label}`}
                                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md h-[42px] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:text-gray-400"
                                />
                                <datalist id={`add-${f.name}-list`}>
                                    {f.options.map(o => <option key={o} value={o} />)}
                                </datalist>
                            </div>
                        ))}

                        {/* Footer Buttons (Inside Form) */}
                        <div className="pt-4 border-t border-gray-100 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={handleClose}
                                className="px-4 py-1.5 text-sm border border-gray-300 rounded-md text-gray-700 hover:bg-white font-medium transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={isSaving}
                                className={`px-4 py-1.5 text-sm bg-blue-600 text-white rounded-md font-semibold transition-all flex items-center gap-2 ${isSaving ? 'opacity-70 cursor-wait' : 'hover:bg-blue-700'
                                    }`}
                            >
                                {isSaving ? (
                                    <>
                                        <Loader2 size={16} className="animate-spin" />
                                        Saving...
                                    </>
                                ) : (
                                    'Save Product'
                                )}
                            </button>
                        </div>
                    </form>
                </div>

                {/* Centered Success Popup Overlay */}
                {showToast && (
                    <div className="absolute inset-0 z-50 flex items-center justify-center bg-white/95 backdrop-blur-sm animate-in fade-in duration-300 rounded-lg">
                        <div className="flex flex-col items-center gap-4 p-6 text-center animate-in zoom-in-95 duration-300">
                            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center text-green-600 mb-2 shadow-sm ring-4 ring-green-50">
                                <CheckCircle size={40} strokeWidth={3} />
                            </div>
                            <div>
                                <h3 className="text-2xl font-bold text-slate-800 mb-1">Success!</h3>
                                <p className="text-slate-600 font-medium">Product added to Pending</p>
                            </div>
                            <div className="bg-blue-50 text-blue-700 px-4 py-2 rounded-full text-sm font-medium flex items-center gap-2 animate-pulse mt-2">
                                <Loader2 size={16} className="animate-spin" />
                                Refreshing data...
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default AddProductModal;
