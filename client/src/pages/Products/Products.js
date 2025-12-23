import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { inventoryAPI, productsAPI, storesAPI, uploadsAPI } from '../../services/api';
import { MEASURE_UNITS, normalizeUnit } from '../../constants/measureUnits';
import { useAuth } from '../../context/AuthContext';
import { useTheme as useAppTheme } from '../../context/ThemeContext';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Box from '@mui/material/Box';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import InfoIcon from '@mui/icons-material/Info';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';

const BGN_TO_EUR_RATE = 1 / 1.95583; // фиксиран курс
const BGN_TO_EUR_LABEL = `1 BGN = ${BGN_TO_EUR_RATE.toFixed(5)} EUR (1 EUR = 1.95583 BGN)`;
const toNumeric = (value, fallback = 0) => {
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : fallback;
};

const normalizeStoreId = (raw) => {
	if (raw === undefined || raw === null) {
		return null;
	}
	if (typeof raw === 'string') {
		return raw;
	}
	if (typeof raw === 'object') {
		if (typeof raw._id === 'string') {
			return raw._id;
		}
		if (raw._id && typeof raw._id.toString === 'function') {
			return raw._id.toString();
		}
		if (typeof raw.id === 'string') {
			return raw.id;
		}
		if (raw.id && typeof raw.id.toString === 'function') {
			return raw.id.toString();
		}
	}
	if (typeof raw.toString === 'function') {
		const rawString = raw.toString();
		return rawString === '[object Object]' ? null : rawString;
	}
	return null;
};

const buildUploadState = () => ({ loading: false, error: '', info: '' });


function Products() {
	const { user, isGuestAdmin } = useAuth();
	const location = useLocation();
	const { darkMode } = useAppTheme();
	const userRole = (user?.role || '').toLowerCase();
	const isGuest = userRole === 'guest';
	const canManageProducts = !!user && !isGuest;
	const [products, setProducts] = useState([]);
	const [stores, setStores] = useState([]);
	const [selectedProduct, setSelectedProduct] = useState(null);
	const [selectedStore, setSelectedStore] = useState("");
	const [showCreateForm, setShowCreateForm] = useState(false);
	const [showEditForm, setShowEditForm] = useState(false);
	const [editProduct, setEditProduct] = useState(null);
	const [searchTerm, setSearchTerm] = useState('');
	const blankPriceState = { purchase: '', wholesale: '', retail: '', vat: '' };
	const createNewProductState = () => ({
		name: "",
		description: "",
		category: "Осветителни тела",
		brand: "",
		model: "",
		barcode: "",
		stock: "",
		unitOfMeasure: 'бр.',
		price: { ...blankPriceState },
		status: "normal",
		imageUrl: "",
		specifications: {},
		storeId: ""
	});
	const [newProduct, setNewProduct] = useState(() => createNewProductState());
	const [status, setStatus] = useState("");
	const [imageUploadState, setImageUploadState] = useState({
		create: buildUploadState(),
		edit: buildUploadState()
	});
	const [imagePreview, setImagePreview] = useState(null);
		React.useEffect(() => {
			if (!canManageProducts) {
				setShowCreateForm(false);
				setShowEditForm(false);
				setEditProduct(null);
			}
		}, [canManageProducts]);

	useEffect(() => {
		if (location.state?.openCreateProduct && canManageProducts) {
			setShowEditForm(false);
			setEditProduct(null);
			setNewProduct(createNewProductState());
			setShowCreateForm(true);
		}
	}, [location.state, canManageProducts]);
	const [moveDialogOpen, setMoveDialogOpen] = useState(false);
	const [moveTargetStore, setMoveTargetStore] = useState("");
	const [inventoryDialogOpen, setInventoryDialogOpen] = useState(false);
	const [inventoryDialogProduct, setInventoryDialogProduct] = useState(null);
	const [inventoryForm, setInventoryForm] = useState({ storeId: '', quantity: '', minStock: '', mode: 'adjustment' });
	const [inventoryDialogError, setInventoryDialogError] = useState('');
	const [inventoryDialogLoading, setInventoryDialogLoading] = useState(false);
	const [duplicateDialogOpen, setDuplicateDialogOpen] = useState(false);
	const [duplicateProduct, setDuplicateProduct] = useState(null);
	const [duplicateStoreId, setDuplicateStoreId] = useState('');
	const [duplicateQuantity, setDuplicateQuantity] = useState('1');
	const [duplicateMode, setDuplicateMode] = useState('adjustment');
	const [duplicateMinStock, setDuplicateMinStock] = useState('');
	const [duplicateDialogLoading, setDuplicateDialogLoading] = useState(false);
	const [duplicateDialogError, setDuplicateDialogError] = useState('');
	const categoryOptions = ["Осветителни тела", "Крушки", "Ключове и Контакти", "Ел.Материали", "Аксесуари", "Кабели и други"];
	const isTouchDevice = React.useMemo(() => {
		if (typeof window === 'undefined') {
			return false;
		}
		const nav = window.navigator || {};
		return 'ontouchstart' in window || nav.maxTouchPoints > 0 || nav.msMaxTouchPoints > 0;
	}, []);
	const renderTooltip = React.useCallback((title, element) => {
		if (isTouchDevice || !title) {
			return element;
		}
		return (
			<Tooltip title={title} enterTouchDelay={0} leaveTouchDelay={2000} disableInteractive>
				{element}
			</Tooltip>
		);
	}, [isTouchDevice]);

	const requireProductPermission = () => {
		if (canManageProducts) {
			return true;
		}
		setStatus('Нямате такива права.');
		return false;
	};

	const palette = {
		surface: darkMode ? '#1e1e1e' : '#fafafa',
		paper: darkMode ? '#1b1b1b' : '#ffffff',
		header: darkMode ? '#263238' : '#e3f2fd',
		border: darkMode ? 'rgba(255,255,255,0.12)' : '#e0e0e0',
		text: darkMode ? '#f5f5f5' : '#212121',
		textMuted: darkMode ? '#b0bec5' : '#424242',
		shadow: darkMode ? '0 2px 8px rgba(0,0,0,0.6)' : '0 2px 8px rgba(0,0,0,0.08)'
	};

	const optionStyle = {
		backgroundColor: darkMode ? '#1f262c' : '#ffffff',
		color: palette.text
	};

	const IMAGE_PLACEHOLDER = 'https://via.placeholder.com/120x120?text=No+Img';

	const containerStyle = {
		background: darkMode ? '#111518' : '#ffffff',
		color: palette.text,
		padding: 24,
		borderRadius: 16,
		boxShadow: palette.shadow,
		border: `1px solid ${palette.border}`,
		transition: 'background 0.3s ease, color 0.3s ease'
	};

	const tableHeaderStyle = {
		background: darkMode ? 'rgba(144,202,249,0.12)' : palette.header,
		color: darkMode ? '#e3f2fd' : palette.text,
		borderBottom: `2px solid ${palette.border}`,
		fontSize: '0.85rem',
		whiteSpace: 'nowrap'
	};

	const canViewBrandInfo = !isGuestAdmin;
	const canViewWholesaleInfo = !isGuestAdmin;

	const productTableColumnWidths = React.useMemo(() => {
		const widths = ['12%', '18%', '10%', '10%', '10%', '8%', '8%', '9%', '18%'];
		return canViewBrandInfo ? widths : widths.filter((_, idx) => idx !== 3);
	}, [canViewBrandInfo]);
	const productCellBaseStyle = {
		padding: '6px 8px',
		whiteSpace: 'nowrap',
		overflow: 'hidden',
		textOverflow: 'ellipsis',
		lineHeight: 1.25,
		fontSize: '0.95rem'
	};
	const productImageCellStyle = {
		...productCellBaseStyle,
		textAlign: 'center',
		whiteSpace: 'normal'
	};
	const productActionsCellStyle = {
		padding: '4px 16px',
		textAlign: 'center',
		minWidth: 260,
		whiteSpace: 'nowrap',
		overflow: 'visible'
	};

	const getProductImageSrc = (url) => {
		if (typeof url === 'string' && url.trim().length > 0) {
			return url.trim();
		}
		return IMAGE_PLACEHOLDER;
	};

	const renderProductImageThumb = (url, name) => (
		<div style={{ display: 'flex', justifyContent: 'center' }}>
			<img
				src={getProductImageSrc(url)}
				alt={name || 'product'}
				style={{ width: 70, height: 50, objectFit: 'cover', borderRadius: 8, border: `1px solid ${palette.border}`, boxShadow: palette.shadow }}
				onError={(e) => {
					if (e.currentTarget.src !== IMAGE_PLACEHOLDER) {
						e.currentTarget.src = IMAGE_PLACEHOLDER;
					}
				}}
			/>
		</div>
	);
	const searchFieldStyle = {
		padding: '12px 18px',
		borderRadius: 14,
		border: `2px solid ${darkMode ? '#90caf9' : '#1976d2'}`,
		background: darkMode ? 'rgba(144,202,249,0.12)' : 'rgba(25,118,210,0.08)',
		color: palette.text,
		fontSize: '1rem',
		fontWeight: 500,
		minWidth: 320,
		outline: 'none',
		transition: 'border 0.2s ease, box-shadow 0.2s ease'
	};

	const formatTextCell = (value) => {
		if (value === null || value === undefined) {
			return '—';
		}
		if (typeof value === 'string') {
			const trimmed = value.trim();
			return trimmed.length ? trimmed : '—';
		}
		return value;
	};

	const orderProductsByNewest = React.useCallback((list = []) => {
		if (!Array.isArray(list)) {
			return [];
		}

		const extractTimestamp = (product = {}) => {
			const created = product.createdAt ? new Date(product.createdAt).getTime() : null;
			if (created && !Number.isNaN(created)) {
				return created;
			}
			const updated = product.updatedAt ? new Date(product.updatedAt).getTime() : null;
			if (updated && !Number.isNaN(updated)) {
				return updated;
			}
			const rawId = typeof product._id === 'string'
				? product._id
				: (typeof product.id === 'string' ? product.id : null);
			if (rawId && rawId.length >= 8) {
				const hexTime = rawId.slice(0, 8);
				const parsed = parseInt(hexTime, 16);
				if (!Number.isNaN(parsed)) {
					return parsed * 1000;
				}
			}
			return 0;
		};

		return [...list].sort((a, b) => extractTimestamp(b) - extractTimestamp(a));
	}, []);

	const getStoreInventoryEntry = React.useCallback((product, storeId) => {
		const normalizedTargetId = normalizeStoreId(storeId);
		if (!product || !normalizedTargetId) {
			return null;
		}
		if (Array.isArray(product.inventoryByStore) && product.inventoryByStore.length > 0) {
			const match = product.inventoryByStore.find((entry) => {
				const entryId = normalizeStoreId(entry?.storeId);
				return entryId === normalizedTargetId;
			});
			if (match) {
				return match;
			}
		}
		const fallbackStoreId = normalizeStoreId(product.storeId);
		if (fallbackStoreId === normalizedTargetId) {
			return {
				storeId: fallbackStoreId,
				quantity: product.stock ?? product.totalStock ?? 0,
				minStock: product.minStock ?? 0,
				storeName: product.storeName || undefined
			};
		}
		return null;
	}, []);

	// Зареждане на продукти и магазини при mount
	const PRODUCTS_FETCH_LIMIT = 50000;

	React.useEffect(() => {
		async function fetchData() {
			try {
				const prodRes = await productsAPI.getAll({ limit: PRODUCTS_FETCH_LIMIT });
				const incomingProducts = prodRes.data.data.products || prodRes.data.data || [];
				setProducts(orderProductsByNewest(incomingProducts));
			} catch (err) {
				setStatus('Грешка при зареждане на продукти!');
			}
			try {
				const storesRes = await storesAPI.getAll();
				setStores(storesRes.data.data.stores || storesRes.data.data || []);
			} catch (err) {
				setStatus('Грешка при зареждане на магазини!');
			}
		}
		fetchData();
	}, [orderProductsByNewest]);

	const tableRowColors = darkMode
		? ['rgba(255,255,255,0.03)', 'rgba(255,255,255,0.07)']
		: ['#ffffff', '#f6f8fb'];

	const filteredProducts = React.useMemo(() => {
		if (!Array.isArray(products)) {
			return [];
		}
		return products.filter((product) => {
			const matchesSearch = (() => {
				if (!searchTerm.trim()) {
					return true;
				}
				const needle = searchTerm.trim().toLowerCase();
				return [product.name, product.brand, product.model, product.barcode]
					.filter(Boolean)
					.some((field) => field.toString().toLowerCase().includes(needle));
			})();
			if (!matchesSearch) {
				return false;
			}
			if (!selectedStore) {
				return true;
			}
			return Boolean(getStoreInventoryEntry(product, selectedStore));
		});
	}, [products, searchTerm, selectedStore, getStoreInventoryEntry]);

	const resolveDisplayStock = React.useCallback((product) => {
		const targetedEntry = selectedStore ? getStoreInventoryEntry(product, selectedStore) : null;
		if (targetedEntry) {
			return Number.isFinite(targetedEntry.quantity) ? targetedEntry.quantity : 0;
		}
		if (Number.isFinite(product.stock)) {
			return product.stock;
		}
		if (Number.isFinite(product.totalStock)) {
			return product.totalStock;
		}
		return 0;
	}, [selectedStore, getStoreInventoryEntry]);

	const openEditFormWithProduct = React.useCallback((product, overrides = {}) => {
		if (!product) {
			return;
		}
		const merged = { ...product, ...overrides };
		const productPrice = (product.price && typeof product.price === 'object') ? product.price : {};
		const overridePrice = (overrides.price && typeof overrides.price === 'object') ? overrides.price : {};
		const resolvedRetail = toNumeric(
			overridePrice.retail ?? productPrice.retail ?? overrides.sellPrice ?? product.sellPrice,
			0
		);
		const resolvedWholesale = toNumeric(
			overridePrice.wholesale ?? productPrice.wholesale ?? overrides.sellPrice ?? product.sellPrice ?? resolvedRetail,
			resolvedRetail
		);
		const resolvedPurchase = toNumeric(
			overridePrice.purchase ?? productPrice.purchase ?? overrides.costPrice ?? product.costPrice,
			0
		);
		const resolvedVat = toNumeric(
			overridePrice.vat ?? productPrice.vat ?? (resolvedRetail * 0.2),
			resolvedRetail * 0.2
		);
		const normalizedPrice = {
			purchase: resolvedPurchase,
			wholesale: resolvedWholesale,
			retail: resolvedRetail,
			vat: resolvedVat
		};

		setEditProduct({
			...merged,
			unitOfMeasure: normalizeUnit(merged.unitOfMeasure),
			price: normalizedPrice,
			sellPrice: resolvedRetail,
			stock: toNumeric(merged.stock ?? merged.totalStock ?? merged.quantity ?? 0, 0),
			stockAdjustment: 0
		});
		setShowEditForm(true);
	}, [setEditProduct, setShowEditForm]);

	const inventoryDialogSelectedEntry = React.useMemo(() => {
		if (!inventoryDialogProduct || !inventoryForm.storeId) {
			return null;
		}
		return getStoreInventoryEntry(inventoryDialogProduct, inventoryForm.storeId);
	}, [inventoryDialogProduct, inventoryForm.storeId, getStoreInventoryEntry]);

	const duplicateDialogSelectedEntry = React.useMemo(() => {
		if (!duplicateProduct || !duplicateStoreId) {
			return null;
		}
		return getStoreInventoryEntry(duplicateProduct, duplicateStoreId);
	}, [duplicateProduct, duplicateStoreId, getStoreInventoryEntry]);


	// Handler functions (actual logic)
	const handleCreateProduct = async (e) => {
		e.preventDefault();
		if (!requireProductPermission()) {
			return;
		}
		try {
			const trimmedName = newProduct.name.trim();
			const trimmedModel = newProduct.model.trim();
			const sellPrice = Number(newProduct.price.retail) || 0;
			const stock = Number(newProduct.stock);
			const costPrice = Number(newProduct.price.purchase || newProduct.price.wholesale || 0);
			const targetStoreId = (newProduct.storeId || '').trim();

			if (!trimmedName || !newProduct.category || !trimmedModel || !Number.isFinite(sellPrice)) {
				setStatus('Моля, попълнете всички задължителни полета!');
				return;
			}
			if (!Number.isInteger(stock) || stock < 0) {
				setStatus('Наличността трябва да е цяло, неотрицателно число.');
				return;
			}
			if (!Number.isFinite(sellPrice) || sellPrice <= 0) {
				setStatus('Продажната цена трябва да е положително число.');
				return;
			}

			if (!targetStoreId) {
				setStatus('Моля, изберете магазин, в който да се зареди наличността.');
				return;
			}

			const payload = {
				name: trimmedName,
				category: newProduct.category,
				model: trimmedModel,
				sellPrice,
				stock,
				unitOfMeasure: normalizeUnit(newProduct.unitOfMeasure),
				costPrice: Number.isFinite(costPrice) && costPrice >= 0 ? costPrice : 0,
				description: newProduct.description.trim() || undefined,
				brand: newProduct.brand.trim() || undefined,
				barcode: newProduct.barcode.trim() || undefined,
				supplier: newProduct.supplier?.trim() || undefined,
				imageUrl: newProduct.imageUrl?.trim() || undefined,
				specifications: newProduct.specifications && Object.keys(newProduct.specifications).length ? newProduct.specifications : undefined,
				...(targetStoreId ? { storeId: targetStoreId } : {})
			};

			await productsAPI.create(payload);
			setStatus('Продуктът е създаден успешно!');
			const preservedStoreId = newProduct.storeId;
			setNewProduct(() => ({
				...createNewProductState(),
				storeId: preservedStoreId || ''
			}));
			// Автоматично презареждане на продукти
			setTimeout(async () => {
				const prodRes = await productsAPI.getAll({ limit: PRODUCTS_FETCH_LIMIT });
				const incomingProducts = prodRes.data.data.products || prodRes.data.data || [];
				setProducts(orderProductsByNewest(incomingProducts));
			}, 500);
		} catch (err) {
			let errorMsg = 'Грешка при създаване!';
			if (err.response?.data?.errors) {
				errorMsg = err.response.data.errors.map(e => e.msg).join(', ');
			} else if (err.response?.data?.message) {
				errorMsg = err.response.data.message;
			} else if (err.response?.data?.error) {
				errorMsg = err.response.data.error;
			} else if (err.message) {
				errorMsg = err.message;
			}
			if (err.response?.status === 409 && err.response?.data?.data?.product) {
				const conflictProductSummary = err.response.data.data.product;
				let productToLoad = conflictProductSummary;
				const conflictId = conflictProductSummary._id || conflictProductSummary.id;
				if (conflictId) {
					try {
						const fullProductRes = await productsAPI.getById(conflictId);
						productToLoad = fullProductRes.data?.data?.product || fullProductRes.data?.data || productToLoad;
					} catch (fetchErr) {
						console.warn('Failed to load full product details after duplicate detection:', fetchErr);
					}
				}
				const defaultStoreId = newProduct.storeId || selectedStore || normalizeStoreId(productToLoad.storeId) || '';
				const hasEntryInDefaultStore = defaultStoreId
					? Boolean(getStoreInventoryEntry(productToLoad, defaultStoreId))
					: false;
				setDuplicateProduct(productToLoad);
				setDuplicateStoreId(defaultStoreId);
				setDuplicateMode(hasEntryInDefaultStore ? 'adjustment' : 'set');
				setDuplicateQuantity(hasEntryInDefaultStore ? '1' : '0');
				setDuplicateMinStock('');
				setDuplicateDialogError('');
				setDuplicateDialogOpen(true);
				setShowCreateForm(false);
				errorMsg = `${errorMsg} Вижте заредените данни и изберете магазин/склад.`;
			}
			setStatus(errorMsg);
		}
	};

	const handleNewProductChange = (e) => {
		const { name, value, type } = e.target;
		const normalizedValue = type === 'number'
			? value.replace(/,/g, '.')
			: value;

		if (name.startsWith('price.')) {
			const priceKey = name.split('.')[1];
			setNewProduct(prev => ({
				...prev,
				price: {
					...prev.price,
					[priceKey]: normalizedValue
				}
			}));
		} else {
			setNewProduct(prev => ({ ...prev, [name]: normalizedValue }));
		}
	};

		const handleProductImageUpload = async (event, context = 'create') => {
			const key = context === 'edit' ? 'edit' : 'create';
			const file = event.target.files?.[0];

			if (!file) {
				return;
			}

			setImageUploadState(prev => ({
				...prev,
				[key]: { loading: true, error: '', info: '' }
			}));

			try {
				const formData = new FormData();
				formData.append('images', file);
				const response = await uploadsAPI.uploadProductImage(formData);
				const uploadedFiles = response?.data?.data?.files || [];
				const fallbackUrl = uploadedFiles[0]?.urls?.medium
					|| uploadedFiles[0]?.urls?.large
					|| uploadedFiles[0]?.urls?.original;
				const defaultUrl = response?.data?.data?.defaultUrl || fallbackUrl;

				if (!defaultUrl) {
					throw new Error('Сървърът не върна валиден адрес на снимката.');
				}

				if (key === 'create') {
					setNewProduct(prev => ({ ...prev, imageUrl: defaultUrl }));
				} else {
					setEditProduct(prev => (prev ? { ...prev, imageUrl: defaultUrl } : prev));
				}

				setImageUploadState(prev => ({
					...prev,
					[key]: { loading: false, error: '', info: 'Снимката е качена успешно.' }
				}));
			} catch (error) {
				const message = error.response?.data?.error?.message
					|| error.response?.data?.message
					|| error.message
					|| 'Грешка при качване на снимка.';
				setImageUploadState(prev => ({
					...prev,
					[key]: { loading: false, error: message, info: '' }
				}));
			} finally {
				event.target.value = '';
			}
		};

		const handleClearProductImage = (context = 'create') => {
			const key = context === 'edit' ? 'edit' : 'create';

			if (key === 'create') {
				setNewProduct(prev => ({ ...prev, imageUrl: '' }));
			} else {
				setEditProduct(prev => (prev ? { ...prev, imageUrl: '' } : prev));
			}

			setImageUploadState(prev => ({
				...prev,
				[key]: { loading: false, error: '', info: '' }
			}));
		};

	const handleOpenImagePreview = (url, name) => {
		const source = getProductImageSrc(url);
		setImagePreview({ url: source, name: name || 'product' });
	};

	const handleCloseImagePreview = () => {
		setImagePreview(null);
	};

	const handleStoreChange = (e) => {
		setSelectedStore(e.target.value);
	};

	const handleUpdateProduct = async (e) => {
		e.preventDefault();
		if (!requireProductPermission()) {
			return;
		}
		try {
			const trimmedName = editProduct.name?.trim();
			const trimmedModel = editProduct.model?.trim();
			const sellPrice = Number(editProduct.price?.retail ?? editProduct.sellPrice) || 0;
			const costPrice = Number(editProduct.price?.purchase ?? editProduct.costPrice ?? 0);
			const currentStock = Number(editProduct.stock ?? 0);
			const stockAdjustment = Number(editProduct.stockAdjustment ?? 0);

			if (!trimmedName || !editProduct.category || !trimmedModel || !Number.isFinite(sellPrice) || sellPrice <= 0) {
				setStatus('Моля, попълнете валидни стойности за име, категория, модел и цена.');
				return;
			}
			if (!Number.isInteger(currentStock) || currentStock < 0) {
				setStatus('Текущата наличност е невалидна.');
				return;
			}
			if (!Number.isInteger(stockAdjustment) || stockAdjustment < 0) {
				setStatus('Добавените бройки трябва да са цяло, неотрицателно число.');
				return;
			}
			const stock = currentStock + stockAdjustment;

			const updatedProduct = {
				name: trimmedName,
				category: editProduct.category,
				model: trimmedModel,
				sellPrice,
				costPrice: Number.isFinite(costPrice) && costPrice >= 0 ? costPrice : 0,
				stock,
				unitOfMeasure: normalizeUnit(editProduct.unitOfMeasure),
				description: editProduct.description?.trim() || undefined,
				brand: editProduct.brand?.trim() || undefined,
				barcode: editProduct.barcode?.trim() || undefined,
				supplier: editProduct.supplier?.trim() || undefined,
				imageUrl: editProduct.imageUrl?.trim() || undefined,
				specifications: editProduct.specifications && Object.keys(editProduct.specifications).length ? editProduct.specifications : undefined
			};

			await productsAPI.update(editProduct._id, updatedProduct);
			setStatus('Продуктът е обновен успешно!');
			setShowEditForm(false);
			setEditProduct(null);
			// Reload products
			const prodRes = await productsAPI.getAll({ limit: PRODUCTS_FETCH_LIMIT });
			const incomingProducts = prodRes.data.data.products || prodRes.data.data || [];
			setProducts(orderProductsByNewest(incomingProducts));
			setTimeout(() => setStatus(''), 3000);
		} catch (err) {
			setStatus('Грешка при обновяване!');
			setTimeout(() => setStatus(''), 3000);
		}
	};

	const handleEditProductChange = (e) => {
		const { name, value, type } = e.target;
		if (name.startsWith('price.')) {
			const priceKey = name.split('.')[1];
			setEditProduct(prev => ({
				...prev,
				price: {
					...prev.price,
					[priceKey]: type === 'number' ? Number(value) : value
				}
			}));
		} else if (name === 'stockAdjustment') {
			setEditProduct(prev => ({
				...prev,
				stockAdjustment: type === 'number' ? Number(value) : value
			}));
		} else {
			setEditProduct(prev => ({ ...prev, [name]: value }));
		}
	};

	const handleSelectProduct = (product) => {
		setSelectedProduct(prev => {
			const prevId = prev?._id || prev?.id;
			const nextId = product?._id || product?.id;
			if (prevId && nextId && prevId === nextId) {
				return null;
			}
			return product;
		});
	};

	const handleCloseProductDetails = () => {
		setMoveDialogOpen(false);
		setSelectedProduct(null);
	};

	const handleEditProductClick = (product) => {
		if (!requireProductPermission()) {
			return;
		}
		openEditFormWithProduct(product);
	};

	const handleOpenInventoryDialog = (product) => {
		if (!requireProductPermission()) {
			return;
		}
		if (!product) {
			setStatus('Моля, изберете продукт.');
			return;
		}
		const defaultStoreId = selectedStore || normalizeStoreId(product.storeId) || '';
		const hasExistingEntry = product && defaultStoreId
			? Boolean(getStoreInventoryEntry(product, defaultStoreId))
			: false;
		setInventoryDialogProduct(product);
		setInventoryForm({
			storeId: defaultStoreId,
			quantity: hasExistingEntry ? '' : '0',
			minStock: '',
			mode: hasExistingEntry ? 'adjustment' : 'set'
		});
		setInventoryDialogError('');
		setInventoryDialogOpen(true);
	};

	const handleInventoryFieldChange = (event) => {
		const { name, value } = event.target;
		setInventoryForm(prev => {
			if (name === 'storeId') {
				const hasExistingEntry = inventoryDialogProduct && value
					? Boolean(getStoreInventoryEntry(inventoryDialogProduct, value))
					: false;
				return {
					...prev,
					storeId: value,
					mode: hasExistingEntry ? 'adjustment' : 'set',
					quantity: hasExistingEntry ? '' : '0'
				};
			}
			return { ...prev, [name]: value };
		});
		if (inventoryDialogError) {
			setInventoryDialogError('');
		}
	};

	const handleCloseInventoryDialog = () => {
		if (inventoryDialogLoading) {
			return;
		}
		setInventoryDialogOpen(false);
		setInventoryDialogProduct(null);
		setInventoryForm({ storeId: '', quantity: '', minStock: '', mode: 'adjustment' });
		setInventoryDialogError('');
	};

	const handleInventorySubmit = async (event) => {
		event.preventDefault();
		if (!requireProductPermission()) {
			return;
		}
		if (!inventoryDialogProduct) {
			setInventoryDialogError('Няма избран продукт.');
			return;
		}
		const targetStoreId = (inventoryForm.storeId || '').trim();
		if (!targetStoreId) {
			setInventoryDialogError('Моля, изберете магазин.');
			return;
		}
		const isAdjustmentMode = inventoryForm.mode === 'adjustment';
		const parsedQuantity = Number(inventoryForm.quantity);
		const minAllowed = isAdjustmentMode ? 1 : 0;
		if (!Number.isInteger(parsedQuantity) || parsedQuantity < minAllowed) {
			setInventoryDialogError(isAdjustmentMode
				? 'Добавените бройки трябва да са положително цяло число.'
				: 'Въведете валидно цяло число за наличност.');
			return;
		}
		const parsedMinStock = inventoryForm.minStock === '' ? null : Number(inventoryForm.minStock);
		if (parsedMinStock !== null && (!Number.isInteger(parsedMinStock) || parsedMinStock < 0)) {
			setInventoryDialogError('Минималната наличност трябва да е неотрицателно цяло число.');
			return;
		}
		const payload = isAdjustmentMode ? { adjustment: parsedQuantity } : { quantity: parsedQuantity };
		if (parsedMinStock !== null) {
			payload.minStock = parsedMinStock;
		}
		const productId = inventoryDialogProduct._id || inventoryDialogProduct.id;
		if (!productId) {
			setInventoryDialogError('Неуспешно разпознаване на избрания продукт.');
			return;
		}
		setInventoryDialogLoading(true);
		setInventoryDialogError('');
		try {
			await inventoryAPI.upsert(targetStoreId, productId, payload);
			setStatus('Наличността е обновена успешно.');
			const prodRes = await productsAPI.getAll({ limit: PRODUCTS_FETCH_LIMIT });
			const incomingProducts = prodRes.data.data.products || prodRes.data.data || [];
			setProducts(orderProductsByNewest(incomingProducts));
			setInventoryDialogOpen(false);
			setInventoryDialogProduct(null);
			setInventoryForm({ storeId: '', quantity: '', minStock: '', mode: 'adjustment' });
		} catch (err) {
			const errorMsg = err.response?.data?.message || err.response?.data?.error || err.message || 'Грешка при обновяване на наличността.';
			setInventoryDialogError(errorMsg);
		} finally {
			setInventoryDialogLoading(false);
		}
	};

	const duplicateStoreSelectRef = React.useRef(null);

	const handleDuplicateStorePickerFocus = () => {
		duplicateStoreSelectRef.current?.focus();
	};

	const handleDuplicateStoreChange = (event) => {
		const value = event.target.value;
		setDuplicateStoreId(value);
		if (duplicateProduct && value) {
			const hasEntry = Boolean(getStoreInventoryEntry(duplicateProduct, value));
			setDuplicateMode(hasEntry ? 'adjustment' : 'set');
			setDuplicateQuantity(hasEntry ? '1' : '0');
		}
		if (duplicateDialogError) {
			setDuplicateDialogError('');
		}
	};

	const handleDuplicateQuantityChange = (event) => {
		setDuplicateQuantity(event.target.value);
		if (duplicateDialogError) {
			setDuplicateDialogError('');
		}
	};

	const handleDuplicateModeChange = (event) => {
		const value = event.target.value;
		setDuplicateMode(value);
		if (value === 'set' && duplicateQuantity === '') {
			setDuplicateQuantity('0');
		}
		if (duplicateDialogError) {
			setDuplicateDialogError('');
		}
	};

	const handleDuplicateMinStockChange = (event) => {
		setDuplicateMinStock(event.target.value);
		if (duplicateDialogError) {
			setDuplicateDialogError('');
		}
	};

	const handleCloseDuplicateDialog = () => {
		if (duplicateDialogLoading) {
			return;
		}
		setDuplicateDialogOpen(false);
		setDuplicateProduct(null);
		setDuplicateStoreId('');
		setDuplicateQuantity('1');
		setDuplicateMode('adjustment');
		setDuplicateMinStock('');
		setDuplicateDialogError('');
	};

	const handleDuplicateEditProduct = () => {
		if (!duplicateProduct) {
			return;
		}
		openEditFormWithProduct(duplicateProduct);
		setShowCreateForm(false);
		handleCloseDuplicateDialog();
	};

	const handleDuplicateAddToStore = async (event) => {
		if (event) {
			event.preventDefault();
		}
		if (!requireProductPermission()) {
			return;
		}
		if (!duplicateProduct) {
			setDuplicateDialogError('Липсва продукт за обработка.');
			return;
		}
		const targetStoreId = (duplicateStoreId || '').trim();
		if (!targetStoreId) {
			setDuplicateDialogError('Моля, изберете магазин или склад.');
			return;
		}
		const isAdjustmentMode = duplicateMode === 'adjustment';
		const parsedQuantity = Number(duplicateQuantity);
		const minAllowed = isAdjustmentMode ? 1 : 0;
		if (!Number.isInteger(parsedQuantity) || parsedQuantity < minAllowed) {
			setDuplicateDialogError(isAdjustmentMode
				? 'Добавените бройки трябва да са положително цяло число.'
				: 'Въведете валидно цяло число за наличност.');
			return;
		}
		const parsedMinStock = duplicateMinStock === '' ? null : Number(duplicateMinStock);
		if (parsedMinStock !== null && (!Number.isInteger(parsedMinStock) || parsedMinStock < 0)) {
			setDuplicateDialogError('Минималната наличност трябва да е неотрицателно цяло число.');
			return;
		}
		const payload = isAdjustmentMode ? { adjustment: parsedQuantity } : { quantity: parsedQuantity };
		if (parsedMinStock !== null) {
			payload.minStock = parsedMinStock;
		}
		const productId = duplicateProduct._id || duplicateProduct.id;
		if (!productId) {
			setDuplicateDialogError('Неуспешно разпознаване на избрания продукт.');
			return;
		}
		setDuplicateDialogLoading(true);
		setDuplicateDialogError('');
		let shouldCloseDialog = false;
		try {
			await inventoryAPI.upsert(targetStoreId, productId, payload);
			setStatus('Наличността е обновена успешно.');
			const prodRes = await productsAPI.getAll({ limit: PRODUCTS_FETCH_LIMIT });
			const incomingProducts = prodRes.data.data.products || prodRes.data.data || [];
			setProducts(orderProductsByNewest(incomingProducts));
			shouldCloseDialog = true;
		} catch (error) {
			const message = error.response?.data?.message || error.response?.data?.error || error.message || 'Грешка при обновяване на наличността.';
			setDuplicateDialogError(message);
		} finally {
			setDuplicateDialogLoading(false);
			if (shouldCloseDialog) {
				handleCloseDuplicateDialog();
			}
		}
	};

	// Move product between stores
	const handleMoveProduct = async () => {
		if (!requireProductPermission()) {
			return;
		}
		if (!selectedProduct || !moveTargetStore) {
			setStatus('Моля, изберете продукт и магазин!');
			return;
		}
		try {
			await storesAPI.moveProduct(selectedProduct._id, moveTargetStore);
			setStatus('Продуктът е преместен успешно!');
			setMoveDialogOpen(false);
			setMoveTargetStore("");
			// ...може да се добави презареждане на продукти...
		} catch (err) {
			setStatus('Грешка при преместване!');
		}
	};

	const handleDeleteProduct = async (productId) => {
		if (!user || user.role !== 'admin') {
			setStatus('Само администратор може да изтрива продукти.');
			return;
		}

		if (!window.confirm('Сигурни ли сте, че искате да изтриете този продукт?')) {
			return;
		}

		try {
			await productsAPI.delete(productId, { params: { permanent: true } });
			setProducts(prev => {
				const remaining = Array.isArray(prev)
					? prev.filter(product => (product._id || product.id) !== productId)
					: [];
				return orderProductsByNewest(remaining);
			});
			setStatus('Продуктът е изтрит успешно!');
			setSelectedProduct(prev => (prev && (prev._id || prev.id) === productId ? null : prev));
		} catch (err) {
			const message = err.response?.data?.message || err.response?.data?.error || err.message || 'Грешка при изтриване!';
			setStatus(message);
		}
	};
	// ...existing code...

	// ...existing code...
	return (
		<div style={containerStyle}>
			<h2>Продукти</h2>
			<Button
				variant="contained"
				color={showCreateForm ? "secondary" : "primary"}
				style={{ marginBottom: 20, borderRadius: 8, fontWeight: 600 }}
				disabled={!canManageProducts}
				onClick={() => {
					if (!requireProductPermission()) {
						return;
					}
					setShowCreateForm(v => !v);
				}}
			>
				{showCreateForm ? 'Затвори формата' : 'Добави нов продукт'}
			</Button>
			{!canManageProducts && (
				<div style={{ color: '#d32f2f', marginBottom: 20, fontWeight: 600 }}>Нямате такива права.</div>
			)}
			{canManageProducts && showCreateForm && (
				<form onSubmit={handleCreateProduct} style={{ marginBottom: 30, padding: 24, border: `1px solid ${palette.border}`, borderRadius: 16, maxWidth: 700, background: palette.surface, boxShadow: palette.shadow }}>
					<div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16 }}>
						<h3 style={{ margin: 0, color: '#1976d2' }}>Нов продукт</h3>
						{stores.length > 0 && (
							<label style={{ display: 'flex', flexDirection: 'column', flex: '1 1 260px', color: palette.text }}>
								<span style={{ fontWeight: 600 }}>Магазин <span style={{ color: 'red' }}>*</span></span>
								<select
									name="storeId"
									value={newProduct.storeId}
									onChange={handleNewProductChange}
									required
									style={{ width: '100%', padding: 10, borderRadius: 8, border: `1px solid ${palette.border}`, background: palette.paper, color: palette.text, appearance: 'none' }}
								>
									<option style={optionStyle} value="">--Избери магазин--</option>
									{stores.map(store => (
										<option style={optionStyle} key={store._id} value={store._id}>{store.name}</option>
									))}
								</select>
								<small style={{ color: palette.textMuted }}>Изберете къде да се заведе наличността.</small>
							</label>
						)}
					</div>
					<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
						<div><label>Име: <span style={{color:'red'}}>*</span></label><input name="name" value={newProduct.name} onChange={handleNewProductChange} required style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }} /></div>
						<div><label>Модел: <span style={{color:'red'}}>*</span></label><input name="model" value={newProduct.model} onChange={handleNewProductChange} required style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }} /></div>
						<div>
							<label>Мярка:</label>
							<select
								name="unitOfMeasure"
								value={newProduct.unitOfMeasure}
								onChange={handleNewProductChange}
								style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }}
							>
								{MEASURE_UNITS.map((unit) => (
									<option key={unit} value={unit}>{unit.toUpperCase()}</option>
								))}
							</select>
						</div>
						<div><label>Наличност: <span style={{color:'red'}}>*</span></label><input name="stock" type="number" min="0" value={newProduct.stock} onChange={handleNewProductChange} required style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }} /></div>
						<div><label>Цена (дребно): <span style={{color:'red'}}>*</span></label><input name="price.retail" type="number" min="0" step="0.01" value={newProduct.price.retail} onChange={handleNewProductChange} required style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }} /></div>
						<div><label>Категория: <span style={{color:'red'}}>*</span></label><select name="category" value={newProduct.category} onChange={handleNewProductChange} required style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }}><option value="">--Избери--</option>{categoryOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}</select></div>
						{canViewWholesaleInfo && (
							<div><label>Цена на едро без ДДС:</label><input name="price.wholesale" type="number" min="0" step="0.01" value={newProduct.price.wholesale} onChange={handleNewProductChange} style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }} /></div>
						)}
						<div>
							<label>ДДС (20%) (BGN):</label>
							<input
								name="price.vat"
								type="number"
								min="0"
								step="0.01"
								value={((newProduct.price.retail || 0) * 0.2).toFixed(2)}
								disabled
								style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid transparent', background: 'transparent', color: '#1976d2', fontWeight: 600 }}
							/>
							<small style={{ color: '#1976d2', display: 'block', marginTop: 4 }}>
								ДДС е изчислено автоматично върху продажната Цена на дребно.
							</small>
						</div>
						<div><label>Цена (EUR):</label><input disabled value={newProduct.price.retail ? (newProduct.price.retail * BGN_TO_EUR_RATE).toFixed(2) : ''} style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid transparent', background: 'transparent', color: '#1976d2', fontWeight: 600 }} /> <span style={{fontSize:'0.9em',color:'#1976d2'}}>{BGN_TO_EUR_LABEL}</span></div>
						<div><label>Описание:</label><input name="description" value={newProduct.description} onChange={handleNewProductChange} style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }} /></div>
						{canViewBrandInfo && (
							<div><label>Марка:</label><input name="brand" value={newProduct.brand} onChange={handleNewProductChange} style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }} /></div>
						)}
						<div><label>Баркод:</label><input name="barcode" value={newProduct.barcode} onChange={handleNewProductChange} style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }} /></div>
						<div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 8 }}>
							<label>Снимка:</label>
							<input
								type="url"
								name="imageUrl"
								placeholder="https://..."
								value={newProduct.imageUrl}
								onChange={handleNewProductChange}
								style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }}
							/>
							<small style={{ color: palette.textMuted }}>Поставете адрес или използвайте опцията за качване по-долу.</small>
							<div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
								<span style={{ color: palette.textMuted }}>Преглед:</span>
								{renderProductImageThumb(newProduct.imageUrl, newProduct.name || 'preview')}
							</div>
							<div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
								<input
									type="file"
									accept="image/*"
									onChange={(e) => handleProductImageUpload(e, 'create')}
									disabled={imageUploadState.create.loading}
								/>
								<Button
									type="button"
									variant="outlined"
									size="small"
									color="secondary"
									onClick={() => handleClearProductImage('create')}
									disabled={imageUploadState.create.loading || !newProduct.imageUrl}
								>
									Премахни снимката
								</Button>
							</div>
							<div style={{ minHeight: 18 }}>
								{imageUploadState.create.loading && <small style={{ color: '#1976d2' }}>Качване...</small>}
								{!imageUploadState.create.loading && imageUploadState.create.info && <small style={{ color: 'green' }}>{imageUploadState.create.info}</small>}
								{!imageUploadState.create.loading && imageUploadState.create.error && <small style={{ color: '#d32f2f' }}>{imageUploadState.create.error}</small>}
							</div>
						</div>
					</div>
					<Button type="submit" variant="contained" color="success" style={{ marginTop: 24, borderRadius: 8, fontWeight: 600 }}>Създай продукт</Button>
				</form>
			)}
			{status && (
				<div style={{ color: status.includes('успешно') ? 'green' : 'red', marginBottom: 10, fontWeight: 600, fontSize: '1.1em', transition: 'opacity 0.3s' }}>{status}</div>
			)}
			{user?.role === 'admin' && (
				<div style={{ marginBottom: 20 }}>
					<label htmlFor="store-select">Избери магазин: </label>
					<select
						id="store-select"
						value={selectedStore}
						onChange={handleStoreChange}
						style={{ padding: 8, borderRadius: 8, border: `1px solid ${palette.border}`, background: palette.paper, color: palette.text }}
					>
						<option style={optionStyle} value="">--Избери--</option>
						{stores.map(store => (
							<option style={optionStyle} key={store._id} value={store._id}>{store.name}</option>
						))}
					</select>
				</div>
			)}
			{canManageProducts && showEditForm && editProduct && (
				<form onSubmit={handleUpdateProduct} style={{ marginBottom: 30, padding: 24, border: `1px solid ${palette.border}`, borderRadius: 16, maxWidth: 700, background: palette.surface, boxShadow: palette.shadow }}>
					<h3>Редакция на продукт</h3>
					<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
						<div><label>Име: <span style={{color:'red'}}>*</span></label><input name="name" value={editProduct.name} onChange={handleEditProductChange} required style={{ width: '100%' }} /></div>
						<div><label>Категория: <span style={{color:'red'}}>*</span></label><select name="category" value={editProduct.category} onChange={handleEditProductChange} required style={{ width: '100%' }}><option value="">--Избери--</option>{categoryOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}</select></div>
						{canViewWholesaleInfo && (
							<div><label>Цена на едро:</label><input name="price.wholesale" type="number" min="0" step="0.01" value={editProduct.price && editProduct.price.wholesale !== undefined ? editProduct.price.wholesale : ''} onChange={handleEditProductChange} style={{ width: '100%' }} /></div>
						)}
						<div>
							<label>Цена (дребно): <span style={{color:'red'}}>*</span></label>
							<input
								name="price.retail"
								type="number"
								min="0"
								step="0.01"
								value={(() => {
									const retail = editProduct.price?.retail;
									if (retail === null || retail === undefined || retail === '') {
										return editProduct.sellPrice ?? '';
									}
									return retail;
								})()}
								onChange={handleEditProductChange}
								required
								style={{ width: '100%' }}
							/>
						</div>
						<div>
							<label>ДДС (20%):</label>
							<input
								name="price.vat"
								type="number"
								min="0"
								step="0.01"
								value={(() => {
									const retail = editProduct.price?.retail ?? editProduct.sellPrice ?? 0;
									return (Number(retail) * 0.2).toFixed(2);
								})()}
								disabled
								style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid transparent', background:'transparent', color: '#1976d2', fontWeight: 600 }}
							/>
						</div>
						<div>
							<label>Цена (EUR):</label>
							<input
								disabled
								value={(() => {
									const retail = editProduct.price?.retail ?? editProduct.sellPrice;
									return retail ? (Number(retail) * BGN_TO_EUR_RATE).toFixed(2) : '';
								})()}
								style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid transparent', background: 'transparent', color: '#1976d2', fontWeight: 600 }}
							/>
							<span style={{fontSize:'0.9em',color:'#1976d2'}}>{BGN_TO_EUR_LABEL}</span>
						</div>
						<div><label>Описание:</label><input name="description" value={editProduct.description} onChange={handleEditProductChange} style={{ width: '100%' }} /></div>
						{canViewBrandInfo && (
							<div><label>Марка:</label><input name="brand" value={editProduct.brand} onChange={handleEditProductChange} style={{ width: '100%' }} /></div>
						)}
						<div><label>Модел:</label><input name="model" value={editProduct.model} onChange={handleEditProductChange} style={{ width: '100%' }} /></div>
						<div><label>Баркод:</label><input name="barcode" value={editProduct.barcode} onChange={handleEditProductChange} style={{ width: '100%' }} /></div>
						<div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 8 }}>
							<label>Снимка:</label>
							<input
								type="url"
								name="imageUrl"
								value={editProduct.imageUrl || ''}
								onChange={handleEditProductChange}
								placeholder="https://..."
								style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }}
							/>
							<small style={{ color: palette.textMuted }}>Можете да замените адреса със снимка от компютъра.</small>
							<div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
								<span style={{ color: palette.textMuted }}>Преглед:</span>
								{renderProductImageThumb(editProduct.imageUrl, editProduct.name || 'preview')}
							</div>
							<div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
								<input
									type="file"
									accept="image/*"
									onChange={(e) => handleProductImageUpload(e, 'edit')}
									disabled={imageUploadState.edit.loading}
								/>
								<Button
									type="button"
									variant="outlined"
									size="small"
									color="secondary"
									onClick={() => handleClearProductImage('edit')}
									disabled={imageUploadState.edit.loading || !editProduct.imageUrl}
								>
									Премахни снимката
								</Button>
							</div>
							<div style={{ minHeight: 18 }}>
								{imageUploadState.edit.loading && <small style={{ color: '#1976d2' }}>Качване...</small>}
								{!imageUploadState.edit.loading && imageUploadState.edit.info && <small style={{ color: 'green' }}>{imageUploadState.edit.info}</small>}
								{!imageUploadState.edit.loading && imageUploadState.edit.error && <small style={{ color: '#d32f2f' }}>{imageUploadState.edit.error}</small>}
							</div>
						</div>
						<div>
							<label>Текуща наличност:</label>
							<input
								name="stock"
								type="number"
								min="0"
								value={editProduct.stock ?? 0}
								readOnly
								style={{ width: '100%', background: '#f5f5f5', cursor: 'not-allowed' }}
							/>
							<small style={{ color: palette.textMuted }}>Актуализира се автоматично след добавяне.</small>
						</div>
						<div>
							<label>Добави бройки към наличност:</label>
							<input
								name="stockAdjustment"
								type="number"
								min="0"
								value={editProduct.stockAdjustment ?? 0}
								onChange={handleEditProductChange}
								style={{ width: '100%' }}
							/>
							<small style={{ color: palette.textMuted }}>Въведете само броя нови артикули за добавяне.</small>
						</div>
						<div>
							<label>Мярка:</label>
							<select
								name="unitOfMeasure"
								value={editProduct.unitOfMeasure || 'бр.'}
								onChange={handleEditProductChange}
								style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }}
							>
								{MEASURE_UNITS.map((unit) => (
									<option key={unit} value={unit}>{unit.toUpperCase()}</option>
								))}
							</select>
						</div>
						{user?.role === 'admin' && (
							<div>
								<label>Магазин:</label>
								<select
									name="storeId"
									value={editProduct.storeId || ''}
									onChange={handleEditProductChange}
									style={{ width: '100%', padding: 8, borderRadius: 8, border: `1px solid ${palette.border}`, background: palette.paper, color: palette.text }}
								>
									<option style={optionStyle} value="">--Избери магазин--</option>
									{stores.map(store => (
										<option style={optionStyle} key={store._id} value={store._id}>{store.name}</option>
									))}
								</select>
							</div>
						)}
					</div>
					<button type="submit" style={{ marginTop: 20, padding: '8px 18px', background: '#43a047', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}>Запази промените</button>
					<button type="button" style={{ marginLeft: 10, padding: '8px 18px', background: '#e53935', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }} onClick={() => { setShowEditForm(false); setEditProduct(null); }}>Отказ</button>
				</form>
			)}
			<Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mt: 2 }}>
				<span style={{ color: palette.textMuted, fontWeight: 600 }}>Търси продукт:</span>
				<input
					type="text"
					value={searchTerm}
					onChange={(e) => setSearchTerm(e.target.value)}
					placeholder={canViewBrandInfo ? "Име, марка, модел, баркод" : "Име, модел, баркод"}
					style={searchFieldStyle}
				/>
			</Box>

			<Box
				sx={{
					width: '100%',
					mt: 2,
					overflowX: 'auto',
					borderRadius: 2,
					border: `1px solid ${palette.border}`,
					boxShadow: palette.shadow,
					bgcolor: palette.paper,
					'&::-webkit-scrollbar': { height: 8 },
					'&::-webkit-scrollbar-thumb': {
						background: darkMode ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.2)',
						borderRadius: 999
					}
				}}
			>
			<table
				style={{
					width: '100%',
					minWidth: 900,
					borderCollapse: 'collapse',
					tableLayout: 'fixed',
					background: palette.paper,
					color: palette.text
				}}
			>
					<colgroup>
						{productTableColumnWidths.map((width, idx) => (
							<col key={`product-col-${idx}`} style={{ width }} />
						))}
					</colgroup>
				<thead style={tableHeaderStyle}>
					<tr>
						<th style={{ padding: '10px' }}>Снимка</th>
						<th style={{ padding: '10px' }}>Име</th>
						<th>Кат.</th>
						{canViewBrandInfo && <th style={{ textAlign: 'center' }}>Марка</th>}
						<th style={{ textAlign: 'center' }}>Модел</th>
						<th>Барк.</th>
						<th>Налич.</th>
						<th style={{ textAlign: 'center' }}>Цена</th>
						<th>Действ.</th>
					</tr>
				</thead>
				<tbody style={{ color: palette.text }}>
					{filteredProducts.map((product, index) => (
						<tr
							key={product._id || product.id}
							style={{
								borderBottom: `1px solid ${palette.border}`,
								background: tableRowColors[index % 2],
								color: palette.text,
								transition: 'background 0.2s ease'
							}}
						>
							<td style={productImageCellStyle}>{renderProductImageThumb(product.imageUrl, product.name)}</td>
							<td style={{ ...productCellBaseStyle, fontWeight: 500 }}>{formatTextCell(product.name)}</td>
							<td style={productCellBaseStyle}>{formatTextCell(product.category)}</td>
							{canViewBrandInfo && (
								<td style={{ ...productCellBaseStyle, textAlign: 'center' }}>{formatTextCell(product.brand)}</td>
							)}
							<td style={{ ...productCellBaseStyle, textAlign: 'center' }}>{formatTextCell(product.model)}</td>
							<td style={productCellBaseStyle}>{formatTextCell(product.barcode)}</td>
							<td style={{ ...productCellBaseStyle, textAlign: 'center' }}>{resolveDisplayStock(product)}</td>
							<td style={{ ...productCellBaseStyle, textAlign: 'center', paddingRight: '14px' }}>
								{(() => {
									if (product.price && typeof product.price.retail === 'number' && !isNaN(product.price.retail) && product.price.retail > 0) {
										return Number(product.price.retail).toFixed(2) + ' лв.';
									} else if (typeof product.sellPrice === 'number' && !isNaN(product.sellPrice) && product.sellPrice > 0) {
										return Number(product.sellPrice).toFixed(2) + ' лв.';
									} else {
										return '0.00 лв.';
									}
								})()}
							</td>
							<td style={productActionsCellStyle}>
								<Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', columnGap: { xs: 0.25, md: 0.6 }, rowGap: { xs: 0.4, md: 0 }, flexWrap: { xs: 'wrap', md: 'nowrap' } }}>
									{renderTooltip('Печат', (
										<IconButton color="info" size="small" onClick={() => window.print()} aria-label="Печат">
											<span role="img" aria-label="print">🖨️</span>
										</IconButton>
									))}
									{renderTooltip('Детайли', (
										<IconButton color="primary" size="small" onClick={() => handleSelectProduct(product)} aria-label="Детайли">
											<InfoIcon />
										</IconButton>
									))}
									{canManageProducts && (
										<>
											{renderTooltip('Добави наличност', (
												<IconButton color="secondary" size="small" onClick={() => handleOpenInventoryDialog(product)} aria-label="Добави наличност">
													<AddCircleOutlineIcon />
												</IconButton>
											))}
											{renderTooltip('Редакция', (
												<IconButton color="success" size="small" onClick={() => handleEditProductClick(product)} aria-label="Редакция">
													<EditIcon />
												</IconButton>
											))}
											{renderTooltip('Премести', (
												<IconButton color="warning" size="small" onClick={() => { setSelectedProduct(product); setMoveDialogOpen(true); }} aria-label="Премести">
													<SwapHorizIcon />
												</IconButton>
											))}
										</>
									)}
									{user?.role === 'admin' && renderTooltip('Изтрий', (
										<IconButton
											color="error"
											size="small"
											onClick={() => handleDeleteProduct(product._id || product.id)}
											aria-label="Изтрий"
										>
											<DeleteIcon />
										</IconButton>
									))}
								</Box>
							</td>
						</tr>
					))}
				</tbody>
				</table>
				</Box>
				{selectedStore && filteredProducts.length === 0 && (
					<div style={{ marginTop: 12, color: palette.textMuted }}>
						Няма продукти за избрания магазин.
					</div>
				)}
			<Dialog open={Boolean(selectedProduct)} onClose={handleCloseProductDetails} maxWidth="md" fullWidth>
				{selectedProduct && (
					<>
						<DialogTitle>Продукт: {selectedProduct.name}</DialogTitle>
						<DialogContent dividers>
							{(() => {
								const wholesalePriceRaw = selectedProduct.price?.wholesale ?? selectedProduct.costPrice;
								const hasWholesale = wholesalePriceRaw !== undefined && wholesalePriceRaw !== null && wholesalePriceRaw !== '' && !Number.isNaN(Number(wholesalePriceRaw));
								const wholesalePrice = hasWholesale ? Number(wholesalePriceRaw) : null;
								return (
									<table style={{ width: '100%', borderCollapse: 'collapse', color: palette.text }}>
								<tbody>
									<tr>
										<td>Снимка:</td>
										<td>
											<div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
												<button
													type="button"
													onClick={() => handleOpenImagePreview(selectedProduct.imageUrl, selectedProduct.name)}
													style={{ background: 'none', border: 'none', padding: 0, cursor: 'zoom-in' }}
												>
													{renderProductImageThumb(selectedProduct.imageUrl, selectedProduct.name)}
												</button>
												<small style={{ color: palette.textMuted }}>Кликнете върху снимката за увеличаване</small>
											</div>
										</td>
									</tr>
									<tr><td>Описание:</td><td>{selectedProduct.description}</td></tr>
									<tr><td>Категория:</td><td>{selectedProduct.category}</td></tr>
									{canViewBrandInfo && (
										<tr><td>Марка:</td><td>{selectedProduct.brand}</td></tr>
									)}
									<tr><td>Модел:</td><td>{selectedProduct.model}</td></tr>
									<tr><td>Баркод:</td><td>{selectedProduct.barcode}</td></tr>
									<tr><td>Наличност:</td><td>{selectedProduct.stock}</td></tr>
									{hasWholesale && userRole === 'admin' && canViewWholesaleInfo && (
										<tr><td>Цена на едро без ДДС:</td><td>{wholesalePrice.toFixed(2)} лв.</td></tr>
									)}
									<tr><td>Цена (дребно):</td><td>{
										selectedProduct.price?.retail !== undefined && selectedProduct.price?.retail > 0
											? Number(selectedProduct.price.retail).toFixed(2) + ' лв.'
											: (typeof selectedProduct.sellPrice === 'number' && selectedProduct.sellPrice > 0
												? Number(selectedProduct.sellPrice).toFixed(2) + ' лв.'
												: '0.00 лв.')
									}</td></tr>
									<tr><td>ДДС:</td><td>{selectedProduct.price?.vat !== undefined ? Number(selectedProduct.price.vat).toFixed(2) : '0.00'} лв.</td></tr>
									<tr><td>Цена (EUR):</td><td>{
										selectedProduct.price?.retail !== undefined && selectedProduct.price?.retail > 0
											? (Number(selectedProduct.price.retail) * BGN_TO_EUR_RATE).toFixed(2) + ' €'
											: (typeof selectedProduct.sellPrice === 'number' && selectedProduct.sellPrice > 0
												? (Number(selectedProduct.sellPrice) * BGN_TO_EUR_RATE).toFixed(2) + ' €'
												: '0.00 €')
									}</td></tr>
								</tbody>
								</table>
								);
							})()}
							{Array.isArray(selectedProduct.inventoryByStore) && selectedProduct.inventoryByStore.length > 0 && (
								<div style={{ marginTop: '1.5em' }}>
									<h4 style={{ marginBottom: '0.5em' }}>Наличности по магазини/складове</h4>
									<table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.95rem' }}>
										<thead>
											<tr style={{ backgroundColor: darkMode ? 'rgba(255,255,255,0.08)' : '#f0f4ff' }}>
												<th style={{ textAlign: 'left', padding: '6px 8px' }}>Магазин</th>
												<th style={{ textAlign: 'left', padding: '6px 8px' }}>Град</th>
												<th style={{ textAlign: 'right', padding: '6px 8px' }}>Кол-во</th>
												<th style={{ textAlign: 'right', padding: '6px 8px' }}>Минимум</th>
											</tr>
										</thead>
										<tbody>
											{selectedProduct.inventoryByStore.map((entry) => (
												<tr key={entry.storeId || entry.storeName} style={{ borderBottom: `1px solid ${palette.border}` }}>
													<td style={{ padding: '6px 8px' }}>{entry.storeName}</td>
													<td style={{ padding: '6px 8px' }}>{entry.city || '—'}</td>
													<td style={{ padding: '6px 8px', textAlign: 'right' }}>{entry.quantity ?? 0}</td>
													<td style={{ padding: '6px 8px', textAlign: 'right' }}>{entry.minStock ?? 0}</td>
												</tr>
											))}
										</tbody>
									</table>
								</div>
							)}
						</DialogContent>
						<DialogActions sx={{ flexWrap: 'wrap', gap: 1, justifyContent: 'flex-end' }}>
							{canManageProducts && (
								<>
									<Button variant="contained" color="success" onClick={() => handleOpenInventoryDialog(selectedProduct)}>
										Добави наличност
									</Button>
									<Button variant="contained" color="warning" onClick={() => setMoveDialogOpen(true)}>
										Премести
									</Button>
								</>
							)}
							<Button variant="contained" color="info" onClick={() => window.print()}>
								Печат
							</Button>
							<Button variant="contained" color="error" onClick={handleCloseProductDetails}>
								Затвори
							</Button>
						</DialogActions>
					</>
				)}
			</Dialog>
			<Dialog open={Boolean(imagePreview)} onClose={handleCloseImagePreview} maxWidth="sm" fullWidth>
				{imagePreview && (
					<>
						<DialogTitle>Уголемен преглед</DialogTitle>
						<DialogContent dividers>
							<img
								src={imagePreview.url}
								alt={imagePreview.name || 'product'}
								style={{ width: '100%', height: 'auto', borderRadius: 12, border: `1px solid ${palette.border}` }}
							/>
						</DialogContent>
						<DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
							<Button onClick={handleCloseImagePreview}>Затвори</Button>
							<Button onClick={() => window.open(imagePreview.url, '_blank')}>
								Отвори в нов прозорец
							</Button>
						</DialogActions>
					</>
				)}
			</Dialog>
				{canManageProducts && (
					<Dialog open={duplicateDialogOpen} onClose={handleCloseDuplicateDialog} maxWidth="md" fullWidth>
						<DialogTitle>Продуктът вече съществува</DialogTitle>
						<DialogContent dividers>
							{duplicateProduct ? (
								<div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
									<div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
										<div style={{ flex: '0 0 160px', textAlign: 'center' }}>
											{renderProductImageThumb(duplicateProduct.imageUrl, duplicateProduct.name)}
											<small style={{ color: palette.textMuted }}>Снимката е заредена от съществуващия продукт</small>
										</div>
										<div style={{ flex: '1 1 260px' }}>
											<h3 style={{ margin: '0 0 6px' }}>{duplicateProduct.name}</h3>
											<div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 8 }}>
												<span><strong>Категория:</strong> {duplicateProduct.category || '—'}</span>
												<span><strong>Марка:</strong> {duplicateProduct.brand || '—'}</span>
												<span><strong>Модел:</strong> {duplicateProduct.model || '—'}</span>
												<span><strong>Баркод:</strong> {duplicateProduct.barcode || '—'}</span>
												<span>
													<strong>Наличност (общо):</strong>{' '}
													{(() => {
														if (Number.isFinite(duplicateProduct.totalStock)) {
															return duplicateProduct.totalStock;
														}
														if (Number.isFinite(duplicateProduct.stock)) {
															return duplicateProduct.stock;
														}
														if (Array.isArray(duplicateProduct.inventoryByStore)) {
															return duplicateProduct.inventoryByStore.reduce((sum, entry) => sum + (Number(entry.quantity) || 0), 0);
														}
														return 0;
													})()}
												</span>
												<span><strong>Цена (дребно):</strong> {duplicateProduct.price?.retail ? `${Number(duplicateProduct.price.retail).toFixed(2)} лв.` : (duplicateProduct.sellPrice ? `${Number(duplicateProduct.sellPrice).toFixed(2)} лв.` : '—')}</span>
											</div>
										</div>
									</div>
									<div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
										<div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
											<Button variant="outlined" onClick={handleDuplicateStorePickerFocus} disabled={duplicateDialogLoading}>
												Избери магазин / склад
											</Button>
											<select
												ref={duplicateStoreSelectRef}
												value={duplicateStoreId}
												onChange={handleDuplicateStoreChange}
												disabled={duplicateDialogLoading}
												style={{ minWidth: 220, padding: 10, borderRadius: 8, border: `1px solid ${palette.border}`, background: palette.paper, color: palette.text }}
											>
												<option style={optionStyle} value="">--Избери--</option>
												{stores.map(store => (
													<option style={optionStyle} key={store._id} value={store._id}>{store.name}</option>
												))}
											</select>
										</div>
										<div style={{ color: palette.textMuted, fontSize: '0.9rem' }}>
											{duplicateStoreId ? (
												duplicateDialogSelectedEntry
													? `Текущо количество: ${duplicateDialogSelectedEntry.quantity ?? 0} ${duplicateProduct.unitOfMeasure || 'бр.'}`
													: 'Продуктът не е наличен в този магазин/склад.'
											) : 'Натиснете бутона и изберете магазин или склад.'}
										</div>
										<label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
											<span style={{ fontWeight: 600 }}>Бройки</span>
											<input
												type="number"
												min={duplicateMode === 'adjustment' ? 1 : 0}
												step="1"
												value={duplicateQuantity}
												onChange={handleDuplicateQuantityChange}
												disabled={duplicateDialogLoading}
												style={{ width: '100%', maxWidth: 220, padding: 10, borderRadius: 8, border: `1px solid ${palette.border}` }}
											/>
										</label>
										<div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
											<span style={{ fontWeight: 600 }}>Начин на обновяване</span>
											<label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
												<input
													type="radio"
													name="duplicate-mode"
													value="adjustment"
													checked={duplicateMode === 'adjustment'}
													onChange={handleDuplicateModeChange}
													disabled={duplicateDialogLoading}
												/>
												<span>Добави към наличността</span>
											</label>
											<label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
												<input
													type="radio"
													name="duplicate-mode"
													value="set"
													checked={duplicateMode === 'set'}
													onChange={handleDuplicateModeChange}
													disabled={duplicateDialogLoading}
												/>
												<span>Задай точно количество</span>
											</label>
										</div>
										<label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
											<span style={{ fontWeight: 600 }}>Минимална наличност</span>
											<input
												type="number"
												min="0"
												step="1"
												value={duplicateMinStock}
												onChange={handleDuplicateMinStockChange}
												disabled={duplicateDialogLoading}
												style={{ width: '100%', maxWidth: 220, padding: 10, borderRadius: 8, border: `1px solid ${palette.border}` }}
											/>
										</label>
										{duplicateDialogError && (
											<p style={{ color: '#d32f2f', fontWeight: 600 }}>{duplicateDialogError}</p>
										)}
									</div>
								</div>
							) : (
								<p>Зареждане на данни...</p>
							)}
						</DialogContent>
						<DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
							<Button onClick={handleDuplicateEditProduct} disabled={!duplicateProduct || duplicateDialogLoading}>
								Редактирай продукта
							</Button>
							<Button
								variant="contained"
								color="primary"
								onClick={handleDuplicateAddToStore}
								disabled={duplicateDialogLoading}
							>
								{duplicateDialogLoading ? 'Запазване...' : 'Запази в магазина'}
							</Button>
							<Button onClick={handleCloseDuplicateDialog} disabled={duplicateDialogLoading}>
								Затвори
							</Button>
						</DialogActions>
					</Dialog>
				)}
			{canManageProducts && (
				<Dialog open={inventoryDialogOpen} onClose={handleCloseInventoryDialog} maxWidth="sm" fullWidth>
					<form onSubmit={handleInventorySubmit}>
						<DialogTitle>Добави наличност към продукт</DialogTitle>
						<DialogContent dividers>
							<div style={{ marginBottom: 12 }}>
								<strong style={{ display: 'block', fontSize: '1.05rem' }}>{inventoryDialogProduct?.name || 'Няма избран продукт'}</strong>
								{inventoryDialogProduct?.model && (
									<small style={{ color: palette.textMuted }}>Модел: {inventoryDialogProduct.model}</small>
								)}
							</div>
							<label style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 14 }}>
								<span style={{ fontWeight: 600 }}>Магазин <span style={{ color: 'red' }}>*</span></span>
								<select
									name="storeId"
									value={inventoryForm.storeId}
									onChange={handleInventoryFieldChange}
									disabled={inventoryDialogLoading}
									style={{ width: '100%', padding: 10, borderRadius: 8, border: `1px solid ${palette.border}`, background: palette.paper, color: palette.text }}
								>
									<option style={optionStyle} value="">--Избери--</option>
									{stores.map(store => (
										<option style={optionStyle} key={store._id} value={store._id}>{store.name}</option>
									))}
								</select>
							</label>
							<div style={{ marginBottom: 16, fontSize: '0.9rem', color: palette.textMuted }}>
								{inventoryForm.storeId ? (
									inventoryDialogSelectedEntry
										? `Текущо количество: ${inventoryDialogSelectedEntry.quantity ?? 0} ${inventoryDialogProduct?.unitOfMeasure || 'бр.'}`
										: 'Продуктът все още не е наличен в този магазин.'
								) : 'Изберете магазин, за да видите текущата наличност.'}
							</div>
							<label style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
								<span style={{ fontWeight: 600 }}>Бройки <span style={{ color: 'red' }}>*</span></span>
								<input
									name="quantity"
									type="number"
									min={inventoryForm.mode === 'adjustment' ? 1 : 0}
									step="1"
									value={inventoryForm.quantity}
									onChange={handleInventoryFieldChange}
									disabled={inventoryDialogLoading}
									style={{ width: '100%', padding: 10, borderRadius: 8, border: `1px solid ${palette.border}` }}
								/>
							</label>
							<small style={{ display: 'block', marginTop: -10, marginBottom: 16, color: palette.textMuted }}>
								Оставете стойност 0 в режим "Задай точно количество", за да регистрирате артикула в склада без наличност.
							</small>
							<div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
								<span style={{ fontWeight: 600 }}>Начин на обновяване</span>
								<label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
									<input
										type="radio"
										name="mode"
										value="adjustment"
										checked={inventoryForm.mode === 'adjustment'}
										onChange={handleInventoryFieldChange}
										disabled={inventoryDialogLoading}
									/>
									<span>Добави към наличността</span>
								</label>
								<small style={{ marginLeft: 24, color: palette.textMuted }}>Полето "Бройки" ще се добави към текущата наличност.</small>
								<label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
									<input
										type="radio"
										name="mode"
										value="set"
										checked={inventoryForm.mode === 'set'}
										onChange={handleInventoryFieldChange}
										disabled={inventoryDialogLoading}
									/>
									<span>Задай точно количество</span>
								</label>
								<small style={{ marginLeft: 24, color: palette.textMuted }}>Наличността ще бъде зададена на точно тази стойност.</small>
							</div>
							<label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
								<span style={{ fontWeight: 600 }}>Минимална наличност</span>
								<input
									name="minStock"
									type="number"
									min="0"
									step="1"
									value={inventoryForm.minStock}
									onChange={handleInventoryFieldChange}
									disabled={inventoryDialogLoading}
									style={{ width: '100%', padding: 10, borderRadius: 8, border: `1px solid ${palette.border}` }}
								/>
							</label>
							<small style={{ display: 'block', marginTop: 6, color: palette.textMuted }}>Използвайте за автоматични аларми и по-добро планиране.</small>
							{inventoryDialogError && (
								<p style={{ marginTop: 12, color: '#d32f2f', fontWeight: 600 }}>{inventoryDialogError}</p>
							)}
						</DialogContent>
						<DialogActions>
							<Button onClick={handleCloseInventoryDialog} disabled={inventoryDialogLoading}>Отказ</Button>
							<Button type="submit" variant="contained" color="primary" disabled={inventoryDialogLoading}>
								{inventoryDialogLoading ? 'Запазване...' : 'Запази'}
							</Button>
						</DialogActions>
					</form>
				</Dialog>
			)}
			{canManageProducts && (
				<Dialog open={moveDialogOpen} onClose={() => setMoveDialogOpen(false)}>
					<DialogTitle>Премести продукт</DialogTitle>
					<DialogContent>
						<label htmlFor="move-store-select">Избери магазин:</label>
						<select
							id="move-store-select"
							value={moveTargetStore}
							onChange={e => setMoveTargetStore(e.target.value)}
							style={{ width: '100%', padding: 8, borderRadius: 8, border: `1px solid ${palette.border}`, background: palette.paper, color: palette.text }}
						>
							<option style={optionStyle} value="">--Избери--</option>
							{stores.map(store => (
								<option style={optionStyle} key={store._id} value={store._id}>{store.name}</option>
							))}
						</select>
					</DialogContent>
					<DialogActions>
						<Button variant="contained" onClick={handleMoveProduct}>Премести</Button>
						<Button onClick={() => setMoveDialogOpen(false)}>Затвори</Button>
					</DialogActions>
				</Dialog>
			)}
		</div>
	);
}

export default Products;
