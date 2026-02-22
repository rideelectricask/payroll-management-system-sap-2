import React, { useState, useCallback, useEffect, useMemo, useRef, memo } from 'react';
import { useMitraAuth } from '../contexts/mitraAuthContext';
import { Package, User, Phone, LogOut, Loader2, RefreshCw, FileSpreadsheet, Search, Filter, SortAsc, SortDesc, CheckSquare, Square, Send, Lock, X } from 'lucide-react';
import axios from 'axios';

const API_BASE_URL = 'http://localhost:5000/api';

const createAuthAxios = (token) => {
  const instance = axios.create({ baseURL: API_BASE_URL });
  if (token) {
    instance.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  }
  return instance;
};

const useDebounce = (value, delay) => {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(handler);
  }, [value, delay]);
  return debouncedValue;
};

const TERMINAL_ORDER_STATUSES = ['driver_cancel', 'cancelled'];

const isTerminalStatus = (status) => {
  return TERMINAL_ORDER_STATUSES.includes(status?.toLowerCase());
};

const TabButton = memo(({ id, label, icon, isActive, onClick }) => (
  <button
    onClick={() => onClick(id)}
    className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
      isActive
        ? 'bg-blue-100 text-blue-700 border border-blue-200'
        : 'text-gray-600 hover:bg-gray-50 border border-transparent'
    }`}
  >
    {icon}
    {label}
  </button>
));

const StatusBadge = memo(({ status }) => {
  const getStatusColor = () => {
    switch (status?.toLowerCase()) {
      case 'cod': return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'non_cod': return 'bg-blue-100 text-blue-800 border-blue-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor()}`}>
      {status || '-'}
    </span>
  );
});

const AttendanceStatusBadge = memo(({ status }) => {
  const getStatusConfig = () => {
    switch (status?.toLowerCase()) {
      case 'online': return { bg: 'bg-green-50', text: 'text-green-800', border: 'border-green-200', label: 'ONLINE', icon: '🟢' };
      case 'offline': return { bg: 'bg-red-50', text: 'text-red-800', border: 'border-red-200', label: 'OFFLINE', icon: '🔴' };
      default: return { bg: 'bg-gray-50', text: 'text-gray-800', border: 'border-gray-200', label: status?.toUpperCase() || 'OFFLINE', icon: '⚪' };
    }
  };
  const config = getStatusConfig();
  return (
    <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${config.bg} ${config.text} ${config.border}`}>
      {config.icon} {config.label}
    </span>
  );
});

const BlitzStatusBadge = memo(({ status, driverName }) => {
  const getStatusConfig = () => {
    switch (status?.toLowerCase()) {
      case 'batched': return { bg: 'bg-purple-50', text: 'text-purple-800', border: 'border-purple-200', label: 'Batched', icon: '📦' };
      case 'assigned': return { bg: 'bg-yellow-50', text: 'text-yellow-800', border: 'border-yellow-200', label: 'Assigned', icon: '👤' };
      case 'picked_up': return { bg: 'bg-blue-50', text: 'text-blue-800', border: 'border-blue-200', label: 'Picked Up', icon: '📤' };
      case 'in_transit': return { bg: 'bg-indigo-50', text: 'text-indigo-800', border: 'border-indigo-200', label: 'In Transit', icon: '🚚' };
      case 'delivered': return { bg: 'bg-green-50', text: 'text-green-800', border: 'border-green-200', label: 'Delivered', icon: '✅' };
      case 'cancelled': return { bg: 'bg-red-50', text: 'text-red-800', border: 'border-red-200', label: 'Cancelled', icon: '❌' };
      case 'driver_cancel': return { bg: 'bg-red-50', text: 'text-red-800', border: 'border-red-200', label: 'Driver Cancel', icon: '❌' };
      default: return { bg: 'bg-gray-50', text: 'text-gray-800', border: 'border-gray-200', label: status || 'Available', icon: '📋' };
    }
  };
  const config = getStatusConfig();
  return (
    <div className="flex flex-col gap-1">
      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${config.bg} ${config.text} ${config.border}`}>
        {config.icon} {config.label}
      </span>
      {driverName && !isTerminalStatus(status) && (
        <span className="text-xs text-gray-500 truncate max-w-[150px]" title={driverName}>
          👤 {driverName}
        </span>
      )}
    </div>
  );
});

const LoadingSpinner = memo(() => (
  <div className="flex justify-center items-center h-64">
    <div className="text-center">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mb-3"></div>
      <p className="text-sm text-gray-600">Loading orders...</p>
    </div>
  </div>
));

export default function Mitra() {
  const { driver, token, logout, assignOrders, fetchActiveBatchId, fetchDriverAttendanceStatus } = useMitraAuth();
  const authAxios = useMemo(() => createAuthAxios(token), [token]);
  const [activeTab, setActiveTab] = useState('profile');
  const [allOrders, setAllOrders] = useState([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState(null);
  const [selectedOrders, setSelectedOrders] = useState(new Set());
  const [isAssigning, setIsAssigning] = useState(false);
  const [isValidatingBatches, setIsValidatingBatches] = useState(false);
  const [blitzOrdersData, setBlitzOrdersData] = useState({});
  const [batchDriverData, setBatchDriverData] = useState({});
  const [isFetchingBlitzData, setIsFetchingBlitzData] = useState(false);
  const [unassigningOrders, setUnassigningOrders] = useState(new Set());
  const [isBulkUnassigning, setIsBulkUnassigning] = useState(false);
  const [activeBatchId, setActiveBatchId] = useState(null);
  const [isLoadingBatchId, setIsLoadingBatchId] = useState(false);
  const [attendanceStatus, setAttendanceStatus] = useState('offline');
  const [isLoadingAttendance, setIsLoadingAttendance] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);
  const [sortConfig, setSortConfig] = useState({ key: 'createdAt', direction: 'desc' });
  const [paymentFilter, setPaymentFilter] = useState('');
  const [assignmentFilter, setAssignmentFilter] = useState('');

  const debouncedSearchTerm = useDebounce(searchTerm, 500);
  const searchInputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const hasFetchedRef = useRef(false);

  const projectMapping = {
    jne: 'JNE',
    mup: 'MUP',
    indomaret: 'Indomaret',
    unilever: 'Unilever',
    wings: 'Wings'
  };

  useEffect(() => {
    if (!driver && !token) {
      window.location.href = '/login-mitra';
    }
  }, [driver, token]);

  useEffect(() => {
    if (driver?.driver_id && driver?.driver_phone && !hasFetchedRef.current) {
      hasFetchedRef.current = true;
      setIsLoadingBatchId(true);
      setIsLoadingAttendance(true);

      fetchDriverAttendanceStatus(driver.driver_phone)
        .then(status => setAttendanceStatus(status))
        .catch(() => setAttendanceStatus('offline'))
        .finally(() => setIsLoadingAttendance(false));

      fetchActiveBatchId(driver.driver_id)
        .then(batchId => setActiveBatchId(batchId))
        .catch(() => setActiveBatchId(null))
        .finally(() => setIsLoadingBatchId(false));
    }
  }, [driver, fetchActiveBatchId, fetchDriverAttendanceStatus]);

  const loadActiveBatchId = useCallback(async () => {
    if (!driver?.driver_id) return;
    setIsLoadingBatchId(true);
    try {
      const batchId = await fetchActiveBatchId(driver.driver_id);
      setActiveBatchId(batchId);
    } catch {
    } finally {
      setIsLoadingBatchId(false);
    }
  }, [driver?.driver_id, fetchActiveBatchId]);

  const loadAttendanceStatus = useCallback(async () => {
    if (!driver?.driver_phone) return;
    setIsLoadingAttendance(true);
    try {
      const status = await fetchDriverAttendanceStatus(driver.driver_phone);
      setAttendanceStatus(status);
    } catch {
      setAttendanceStatus('offline');
    } finally {
      setIsLoadingAttendance(false);
    }
  }, [driver?.driver_phone, fetchDriverAttendanceStatus]);

  useEffect(() => {
    if (activeTab === 'profile' && driver?.driver_id && driver?.driver_phone) {
      loadAttendanceStatus();
      loadActiveBatchId();
    }
  }, [activeTab, loadAttendanceStatus, loadActiveBatchId, driver?.driver_id, driver?.driver_phone]);

  const checkBatchDriverAssignment = async (batchId) => {
    try {
      const response = await authAxios.get(`/blitz-proxy/batch-details/${batchId}`, { timeout: 30000 });

      if (response.data.result && response.data.data) {
        const batchData = response.data.data;
        const driverData = batchData.driver || {};
        const driverId = driverData.id || 0;
        const driverName = driverData.name || '';
        const driverMobile = driverData.mobile || '';
        const ordersCount = (batchData.orders || []).length;

        if (ordersCount === 0) return { isAssigned: false, isEmpty: true };
        if (driverId > 0 && driverName) {
          return { isAssigned: true, isEmpty: false, driverId, driverName, driverMobile };
        }
        return { isAssigned: false, isEmpty: false };
      }
      return { isAssigned: false, isEmpty: false };
    } catch {
      return { isAssigned: false, isEmpty: false };
    }
  };

  const validateAllBatches = useCallback(async (orders, currentBlitzOrdersData) => {
    if (!orders || orders.length === 0) return;
    setIsValidatingBatches(true);

    const batchIdsFromBlitz = [...new Set(
      orders
        .map(order => currentBlitzOrdersData[order.merchant_order_id]?.batch_id)
        .filter(batchId => batchId && batchId > 0)
    )];

    const batchDriverInfo = {};
    for (const batchId of batchIdsFromBlitz) {
      const driverInfo = await checkBatchDriverAssignment(batchId);
      batchDriverInfo[batchId] = driverInfo;
    }

    setBatchDriverData(batchDriverInfo);
    setIsValidatingBatches(false);
  }, [authAxios]);

  const fetchBlitzDataForOrders = async (orders) => {
    if (!orders || orders.length === 0) return;
    setIsFetchingBlitzData(true);
    try {
      const merchantOrderIds = orders.map(order => order.merchant_order_id).filter(Boolean);
      const response = await authAxios.post(`/blitz-proxy/search-orders`, { merchantOrderIds }, { timeout: 120000 });
      if (response.data.success) {
        setBlitzOrdersData(response.data.data);
        return response.data.data;
      }
    } catch {
    } finally {
      setIsFetchingBlitzData(false);
    }
    return {};
  };

  const handleUnassignOrder = async (order) => {
    const blitzData = blitzOrdersData[order.merchant_order_id];
    const batchId = blitzData?.batch_id;

    if (!batchId) {
      alert('Order tidak memiliki batch ID');
      return;
    }

    if (!window.confirm(`Unassign order ${order.merchant_order_id} dari batch ${batchId}?`)) return;

    setUnassigningOrders(prev => new Set(prev).add(order._id));

    try {
      const response = await authAxios.post(
        `/blitz-proxy/remove-order-from-batch`,
        { batchId, merchantOrderId: order.merchant_order_id, orderId: order._id, project: driver.project },
        { timeout: 60000 }
      );

      if (response.data.success) {
        alert(`✅ Order ${order.merchant_order_id} berhasil di-unassign dari batch ${batchId}`);
        await loadOrders();
        await loadActiveBatchId();
      } else {
        alert(`❌ Gagal unassign order: ${response.data.message}`);
      }
    } catch (error) {
      alert(`❌ Gagal unassign order: ${error.response?.data?.message || error.message}`);
    } finally {
      setUnassigningOrders(prev => {
        const newSet = new Set(prev);
        newSet.delete(order._id);
        return newSet;
      });
    }
  };

  const handleBulkUnassignOrders = async () => {
    if (selectedOrders.size === 0) {
      alert('Silakan pilih minimal 1 order untuk di-unassign');
      return;
    }

    const selectedOrdersList = allOrders.filter(order => selectedOrders.has(order._id));
    const unassignableOrders = selectedOrdersList.filter(order => canUnassign(order));

    if (unassignableOrders.length === 0) {
      alert('Tidak ada order yang dapat di-unassign dari pilihan Anda');
      return;
    }

    const batchIds = [...new Set(unassignableOrders.map(order => blitzOrdersData[order.merchant_order_id]?.batch_id).filter(Boolean))];

    if (!window.confirm(`Unassign ${unassignableOrders.length} order(s) dari batch ${batchIds.join(', ')}?`)) return;

    setIsBulkUnassigning(true);

    let successCount = 0;
    let failCount = 0;
    const errors = [];

    for (const order of unassignableOrders) {
      const batchId = blitzOrdersData[order.merchant_order_id]?.batch_id;
      if (!batchId) {
        failCount++;
        errors.push(`${order.merchant_order_id}: No batch ID`);
        continue;
      }

      try {
        const response = await authAxios.post(
          `/blitz-proxy/remove-order-from-batch`,
          { batchId, merchantOrderId: order.merchant_order_id, orderId: order._id, project: driver.project },
          { timeout: 60000 }
        );

        if (response.data.success) {
          successCount++;
        } else {
          throw new Error(response.data.message || 'Unassign failed');
        }
      } catch (error) {
        failCount++;
        errors.push(`${order.merchant_order_id}: ${error.message}`);
      }
    }

    setIsBulkUnassigning(false);

    let alertMessage = `✅ Berhasil unassign ${successCount} order(s)`;
    if (failCount > 0) {
      alertMessage += `\n\n⚠️ Gagal unassign ${failCount} order(s)`;
      if (errors.length > 0 && errors.length <= 5) {
        alertMessage += `\n\nErrors:\n${errors.join('\n')}`;
      }
    }

    alert(alertMessage);
    setSelectedOrders(new Set());
    await loadOrders();
    await loadActiveBatchId();
  };

  const loadOrders = useCallback(async () => {
    if (!driver?.project) return;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();
    setIsLoadingOrders(true);
    setOrdersError(null);

    try {
      const response = await authAxios.get(`/merchant-orders/${driver.project}/mitra/all`, {
        signal: abortControllerRef.current.signal
      });

      if (response.data.success) {
        const orders = response.data.data || [];
        setAllOrders(orders);
        const fetchedBlitzData = await fetchBlitzDataForOrders(orders);
        if (fetchedBlitzData && Object.keys(fetchedBlitzData).length > 0) {
          await validateAllBatches(orders, fetchedBlitzData);
        }
      } else {
        setOrdersError(response.data.message || 'Failed to load orders');
      }
    } catch (error) {
      if (error.name !== 'AbortError') {
        setOrdersError(error.response?.data?.message || 'Failed to load merchant orders');
      }
    } finally {
      setIsLoadingOrders(false);
      abortControllerRef.current = null;
    }
  }, [driver?.project]);

  useEffect(() => {
    if (activeTab === 'orders') {
      loadOrders();
    }
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [activeTab, loadOrders]);

  const availablePaymentTypes = useMemo(() => {
    if (!allOrders || allOrders.length === 0) return [];
    return [...new Set(allOrders.map(order => order.payment_type).filter(Boolean))].sort();
  }, [allOrders]);

  const assignmentStatuses = useMemo(() => {
    return ['unassigned', 'assigned', 'created', 'in_progress', 'completed', 'cancelled'];
  }, []);

  const filteredAndSortedOrders = useMemo(() => {
    if (!allOrders) return [];
    let filtered = [...allOrders];

    if (debouncedSearchTerm) {
      const searchLower = debouncedSearchTerm.toLowerCase();
      filtered = filtered.filter(order =>
        Object.values(order).some(value => value && value.toString().toLowerCase().includes(searchLower))
      );
    }

    if (paymentFilter) {
      filtered = filtered.filter(order => order.payment_type === paymentFilter);
    }

    if (assignmentFilter) {
      filtered = filtered.filter(order => (order.assignment_status || 'unassigned') === assignmentFilter);
    }

    if (sortConfig.key) {
      filtered.sort((a, b) => {
        const aValue = a[sortConfig.key] || '';
        const bValue = b[sortConfig.key] || '';
        return sortConfig.direction === 'asc'
          ? aValue.toString().localeCompare(bValue.toString())
          : bValue.toString().localeCompare(aValue.toString());
      });
    }

    return filtered;
  }, [allOrders, debouncedSearchTerm, paymentFilter, assignmentFilter, sortConfig]);

  const paginatedOrders = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredAndSortedOrders.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredAndSortedOrders, currentPage, itemsPerPage]);

  const totalPages = useMemo(() => {
    return Math.ceil(filteredAndSortedOrders.length / itemsPerPage);
  }, [filteredAndSortedOrders.length, itemsPerPage]);

  const isOrderSelectable = useCallback((order) => {
    const blitzData = blitzOrdersData[order.merchant_order_id];

    if (blitzData && isTerminalStatus(blitzData.order_status)) {
      return false;
    }

    const batchId = blitzData?.batch_id;
    if (!batchId || batchId === 0) return true;

    const batchDriver = batchDriverData[batchId];
    if (!batchDriver) return false;
    if (batchDriver.isEmpty) return true;
    if (batchDriver.isAssigned) {
      return parseInt(batchDriver.driverId) === parseInt(driver.driver_id);
    }
    return true;
  }, [blitzOrdersData, batchDriverData, driver?.driver_id]);

  const canUnassign = useCallback((order) => {
    const blitzData = blitzOrdersData[order.merchant_order_id];

    if (!blitzData || isTerminalStatus(blitzData.order_status)) {
      return false;
    }

    const batchId = blitzData?.batch_id;
    if (!batchId) return false;

    const batchDriver = batchDriverData[batchId];
    if (!batchDriver?.isAssigned) return false;

    return parseInt(batchDriver.driverId) === parseInt(driver?.driver_id);
  }, [blitzOrdersData, batchDriverData, driver?.driver_id]);

  const selectableOrders = useMemo(() => {
    return paginatedOrders.filter(order => isOrderSelectable(order));
  }, [paginatedOrders, isOrderSelectable]);

  const unassignableSelectedOrders = useMemo(() => {
    const selectedOrdersList = allOrders.filter(order => selectedOrders.has(order._id));
    return selectedOrdersList.filter(order => canUnassign(order));
  }, [allOrders, selectedOrders, canUnassign]);

  const handleSort = useCallback((key) => {
    setSortConfig(prevSort => ({
      key,
      direction: prevSort.key === key && prevSort.direction === 'asc' ? 'desc' : 'asc'
    }));
    setCurrentPage(1);
  }, []);

  const handleSearchChange = useCallback((value) => {
    setSearchTerm(value);
    setCurrentPage(1);
  }, []);

  const handlePaymentFilter = useCallback((value) => {
    setPaymentFilter(value);
    setCurrentPage(1);
  }, []);

  const handleAssignmentFilter = useCallback((value) => {
    setAssignmentFilter(value);
    setCurrentPage(1);
    setSelectedOrders(new Set());
  }, []);

  const clearAllFilters = useCallback(() => {
    setSearchTerm('');
    setPaymentFilter('');
    setAssignmentFilter('');
    setSortConfig({ key: 'createdAt', direction: 'desc' });
    setCurrentPage(1);
    if (searchInputRef.current) searchInputRef.current.focus();
  }, []);

  const getSortIcon = useCallback((column) => {
    if (sortConfig.key !== column) return <SortAsc className="w-4 h-4 ml-1 text-gray-400" />;
    return sortConfig.direction === 'asc'
      ? <SortAsc className="w-4 h-4 ml-1 text-blue-500" />
      : <SortDesc className="w-4 h-4 ml-1 text-blue-500" />;
  }, [sortConfig]);

  const handleSelectAll = useCallback(() => {
    if (selectedOrders.size === selectableOrders.length && selectableOrders.length > 0) {
      setSelectedOrders(new Set());
    } else {
      setSelectedOrders(new Set(selectableOrders.map(order => order._id)));
    }
  }, [selectableOrders, selectedOrders.size]);

  const handleSelectOrder = useCallback((orderId, order) => {
    if (!isOrderSelectable(order)) return;
    setSelectedOrders(prev => {
      const newSet = new Set(prev);
      if (newSet.has(orderId)) {
        newSet.delete(orderId);
      } else {
        newSet.add(orderId);
      }
      return newSet;
    });
  }, [isOrderSelectable]);

  const handleAssignOrders = async () => {
    if (selectedOrders.size === 0) {
      alert('Silakan pilih minimal 1 order untuk di-assign');
      return;
    }

    setIsLoadingAttendance(true);

    try {
      const currentStatus = await fetchDriverAttendanceStatus(driver.driver_phone);
      setAttendanceStatus(currentStatus);
      setIsLoadingAttendance(false);

      if (currentStatus !== 'online') {
        alert('⚠️ Driver harus ONLINE di aplikasi Blitz terlebih dahulu sebelum dapat menerima assignment.\n\n📱 Silakan:\n1. Buka aplikasi Blitz\n2. Ubah status menjadi ONLINE\n3. Kemudian coba assign kembali');
        return;
      }

      const ordersResponse = await authAxios.get(`/merchant-orders/${driver.project}/mitra/all`);
      const allOrdersData = ordersResponse.data.data || [];
      const selectedOrdersList = allOrdersData.filter(order => selectedOrders.has(order._id));

      const senderNames = [...new Set(selectedOrdersList.map(order => order.sender_name))];

      if (senderNames.length > 1) {
        const validationResponse = await authAxios.post(
          `/merchant-orders/${driver.project}/validate-multiple-senders`,
          { senderNames }
        );

        if (!validationResponse.data.success) {
          const invalidSenders = validationResponse.data.invalidSenders || [];
          alert(
            `⚠️ Sender berikut tidak terdaftar di AdminPanel Validations:\n\n${invalidSenders.join('\n')}\n\nSilakan hubungi admin untuk mendaftarkan sender ini.`
          );
          return;
        }

        const validationMap = validationResponse.data.data;
        const groupedBySender = {};
        selectedOrdersList.forEach(order => {
          const senderName = order.sender_name;
          if (!groupedBySender[senderName]) {
            groupedBySender[senderName] = [];
          }
          groupedBySender[senderName].push(order);
        });

        const senderList = Object.entries(groupedBySender)
          .map(([name, orders]) => `• ${name} (${orders.length} order)`)
          .join('\n');

        if (!window.confirm(`Assign order dari ${senderNames.length} sender berbeda ke driver ${driver.driver_name}?\n\nSender:\n${senderList}\n\nSetiap sender akan diproses secara terpisah.`)) return;

        setIsAssigning(true);

        let totalSuccess = 0;
        let totalFail = 0;
        const failMessages = [];

        for (const [senderName, senderOrders] of Object.entries(groupedBySender)) {
          const validationData = validationMap[senderName];
          const orderIds = senderOrders.map(o => o._id);

          const coordLon = validationData.location.coordinates[0];
          const coordLat = validationData.location.coordinates[1];

          let currentBatchIdForSender = activeBatchId;

          if (currentBatchIdForSender) {
            const nearbyResponse = await authAxios.post(`/blitz-proxy/nearby-drivers`, {
              lat: coordLat,
              lon: coordLon
            });

            if (!nearbyResponse.data.success) {
              currentBatchIdForSender = null;
            } else {
              const nearbyDrivers = nearbyResponse.data.data.driverList || [];
              const driverMatch = nearbyDrivers.find(d => d.driver_phone === driver.driver_phone);
              if (!driverMatch) currentBatchIdForSender = null;
            }
          }

          try {
            let result;
            if (currentBatchIdForSender) {
              const selectedOrdersData = allOrdersData.filter(order => orderIds.includes(order._id));
              const addResponse = await authAxios.post(
                `/blitz-proxy/add-to-existing-batch`,
                {
                  orders: selectedOrdersData,
                  batchId: currentBatchIdForSender,
                  hubId: validationData.business_hub,
                  business: validationData.business,
                  city: validationData.city,
                  serviceType: validationData.service_type
                },
                { timeout: 180000 }
              );

              if (addResponse.data.success) {
                await assignOrders(orderIds, currentBatchIdForSender, validationData);
                result = { success: true, addedToExistingBatch: true, batchId: currentBatchIdForSender, assignedCount: orderIds.length };
              } else {
                result = { success: false, message: addResponse.data.message };
              }
            } else {
              result = await assignOrders(orderIds, null, validationData);
            }

            if (result.success) {
              totalSuccess += orderIds.length;
            } else {
              totalFail += orderIds.length;
              failMessages.push(`${senderName}: ${result.message}`);
            }
          } catch (err) {
            totalFail += orderIds.length;
            failMessages.push(`${senderName}: ${err.message}`);
          }
        }

        setIsAssigning(false);

        let alertMessage = `✅ Berhasil assign ${totalSuccess} order(s)`;
        if (totalFail > 0) {
          alertMessage += `\n\n❌ Gagal assign ${totalFail} order(s):\n${failMessages.join('\n')}`;
        }

        alert(alertMessage);
        setSelectedOrders(new Set());
        await loadOrders();
        const newBatchId = await fetchActiveBatchId(driver.driver_id);
        setActiveBatchId(newBatchId);
        await loadAttendanceStatus();
        return;
      }

      const senderName = senderNames[0];
      const validationResponse = await authAxios.post(
        `/merchant-orders/${driver.project}/validate-sender`,
        { senderName }
      );

      if (!validationResponse.data.success) {
        alert(`⚠️ Sender "${senderName}" tidak terdaftar di AdminPanel Validations.\n\nSilakan hubungi admin untuk mendaftarkan sender ini.`);
        return;
      }

      const validationData = validationResponse.data.data;

      const coordLon = validationData.location.coordinates[0];
      const coordLat = validationData.location.coordinates[1];

      if (!activeBatchId) {
        const nearbyResponse = await authAxios.post(`/blitz-proxy/nearby-drivers`, {
          lat: coordLat,
          lon: coordLon
        });

        if (!nearbyResponse.data.success) {
          alert('⚠️ Gagal mengecek driver nearby. Silakan coba lagi.');
          return;
        }

        const nearbyDrivers = nearbyResponse.data.data.driverList || [];
        const driverMatch = nearbyDrivers.find(d => d.driver_phone === driver.driver_phone);

        if (!driverMatch) {
          alert(`⚠️ Driver tidak ditemukan di area pickup.\n\nPastikan:\n1. Driver sudah ONLINE di aplikasi Blitz\n2. Driver berada di area yang sesuai\n3. GPS aktif di device driver`);
          return;
        }
      }

      if (!window.confirm(`Assign ${selectedOrders.size} order(s) ke driver ${driver.driver_name}?`)) return;

      setIsAssigning(true);

      const orderIds = Array.from(selectedOrders);
      let result;

      if (activeBatchId) {
        const selectedOrdersData = allOrdersData.filter(order => orderIds.includes(order._id));
        const addResponse = await authAxios.post(
          `/blitz-proxy/add-to-existing-batch`,
          {
            orders: selectedOrdersData,
            batchId: activeBatchId,
            hubId: validationData.business_hub,
            business: validationData.business,
            city: validationData.city,
            serviceType: validationData.service_type
          },
          { timeout: 180000 }
        );

        if (addResponse.data.success) {
          await assignOrders(orderIds, activeBatchId, validationData);
          result = {
            success: true,
            addedToExistingBatch: true,
            batchId: activeBatchId,
            assignedCount: orderIds.length,
            driverInfo: { driverName: driver.driver_name }
          };
        } else {
          result = { success: false, message: addResponse.data.message };
        }
      } else {
        result = await assignOrders(orderIds, null, validationData);
      }

      if (result.success) {
        let alertMessage = '';
        if (result.addedToExistingBatch) {
          alertMessage = `✅ Berhasil menambahkan ${result.assignedCount} order(s) ke batch ${activeBatchId}!\n\nBatch ID: ${activeBatchId}\nDriver: ${result.driverInfo.driverName}`;
        } else if (result.batchId) {
          alertMessage = `✅ Berhasil create batch baru!\n\nBatch ID: ${result.batchId}\nTotal Orders: ${result.assignedCount}\nDriver: ${result.driverInfo?.driverName}`;
        } else {
          alertMessage = `⚠️ Assignment selesai tapi ada kendala.\n\n${result.message || ''}`;
        }
        alert(alertMessage);
        setSelectedOrders(new Set());
        await loadOrders();
        const newBatchId = await fetchActiveBatchId(driver.driver_id);
        setActiveBatchId(newBatchId);
        await loadAttendanceStatus();
      } else {
        alert(`❌ Gagal assign orders: ${result.message}\n\n${result.error || ''}`);
      }
    } catch (error) {
      alert(`Terjadi kesalahan: ${error.response?.data?.message || error.message || 'Unknown error'}\n\nSilakan coba lagi atau hubungi admin.`);
    } finally {
      setIsAssigning(false);
      setIsLoadingAttendance(false);
    }
  };

  const renderPagination = () => {
    const totalRecords = filteredAndSortedOrders.length;
    if (totalPages <= 1) return null;

    const getPageNumbers = () => {
      const delta = 2;
      const range = [];
      const rangeWithDots = [];

      for (let i = Math.max(2, currentPage - delta); i <= Math.min(totalPages - 1, currentPage + delta); i++) {
        range.push(i);
      }

      if (currentPage - delta > 2) {
        rangeWithDots.push(1, '...');
      } else {
        rangeWithDots.push(1);
      }

      rangeWithDots.push(...range);

      if (currentPage + delta < totalPages - 1) {
        rangeWithDots.push('...', totalPages);
      } else {
        rangeWithDots.push(totalPages);
      }

      return rangeWithDots;
    };

    return (
      <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200 bg-gray-50">
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-600">
            Menampilkan {((currentPage - 1) * itemsPerPage) + 1} - {Math.min(currentPage * itemsPerPage, totalRecords)} dari {totalRecords} data
          </span>
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-600">Per halaman:</span>
            <select
              value={itemsPerPage}
              onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
              className="px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentPage(currentPage - 1)}
            disabled={currentPage === 1}
            className="px-3 py-1.5 border border-gray-300 rounded-md text-sm hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Sebelumnya
          </button>

          {getPageNumbers().map((page, index) => (
            <button
              key={index}
              onClick={() => typeof page === 'number' ? setCurrentPage(page) : null}
              disabled={page === '...'}
              className={`px-3 py-1.5 border rounded-md text-sm transition-colors ${
                page === currentPage
                  ? 'bg-blue-500 text-white border-blue-500'
                  : page === '...'
                  ? 'cursor-default border-gray-300 text-gray-400'
                  : 'border-gray-300 hover:bg-gray-50'
              }`}
            >
              {page}
            </button>
          ))}

          <button
            onClick={() => setCurrentPage(currentPage + 1)}
            disabled={currentPage === totalPages}
            className="px-3 py-1.5 border border-gray-300 rounded-md text-sm hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Selanjutnya
          </button>
        </div>
      </div>
    );
  };

  const handleLogout = async () => {
    await logout();
    window.location.href = '/login-mitra';
  };

  if (!driver) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-3"></div>
          <p className="text-sm text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="bg-white rounded-xl shadow-lg overflow-hidden mb-6">
          <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center">
                  <Package className="w-8 h-8 text-blue-600" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-white">Mitra Dashboard</h1>
                  <p className="text-blue-100">{projectMapping[driver.project] || driver.project}</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 px-4 py-2 bg-white/20 hover:bg-white/30 text-white rounded-lg transition-colors"
              >
                <LogOut size={18} />
                Logout
              </button>
            </div>
          </div>

          <div className="border-b border-gray-200 bg-gray-50 px-6">
            <div className="flex space-x-2 py-3">
              <TabButton id="profile" label="Profile" icon={<User size={18} />} isActive={activeTab === 'profile'} onClick={setActiveTab} />
              <TabButton id="orders" label="Merchant Orders" icon={<Package size={18} />} isActive={activeTab === 'orders'} onClick={setActiveTab} />
            </div>
          </div>

          {activeTab === 'profile' && (
            <div className="p-6">
              <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-6 border border-blue-200">
                <h3 className="text-lg font-semibold text-blue-900 mb-4 flex items-center gap-2">
                  <User className="w-5 h-5" />
                  Informasi Driver
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white rounded-lg p-4 border border-blue-100">
                    <p className="text-sm text-blue-700 font-medium mb-1">Nama Driver</p>
                    <p className="text-gray-900 font-semibold">{driver.driver_name}</p>
                  </div>
                  <div className="bg-white rounded-lg p-4 border border-blue-100">
                    <p className="text-sm text-blue-700 font-medium mb-1">Driver ID</p>
                    <p className="text-gray-900 font-mono">{driver.driver_id}</p>
                  </div>
                  <div className="bg-white rounded-lg p-4 border border-blue-100">
                    <p className="text-sm text-blue-700 font-medium mb-1">No Telepon</p>
                    <p className="text-gray-900 flex items-center gap-2">
                      <Phone className="w-4 h-4 text-blue-600" />
                      {driver.driver_phone}
                    </p>
                  </div>
                  <div className="bg-white rounded-lg p-4 border border-blue-100">
                    <p className="text-sm text-blue-700 font-medium mb-1">Status</p>
                    {isLoadingAttendance ? (
                      <div className="flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                        <span className="text-gray-600 text-sm">Loading...</span>
                      </div>
                    ) : (
                      <AttendanceStatusBadge status={attendanceStatus} />
                    )}
                  </div>
                  <div className="bg-white rounded-lg p-4 border border-blue-100">
                    <p className="text-sm text-blue-700 font-medium mb-1">Active Batch ID</p>
                    {isLoadingBatchId ? (
                      <div className="flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                        <span className="text-gray-600 text-sm">Loading...</span>
                      </div>
                    ) : activeBatchId ? (
                      <span className="text-gray-900 font-mono font-semibold">#{activeBatchId}</span>
                    ) : (
                      <span className="text-gray-400 text-sm">No active batch</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-6 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-6 border border-blue-200">
                <h3 className="text-lg font-semibold text-blue-900 mb-2">Selamat Datang!</h3>
                <p className="text-gray-700">
                  Anda berhasil login sebagai mitra {projectMapping[driver.project] || driver.project}.
                  Gunakan dashboard ini untuk melihat profil dan mengelola pesanan merchant Anda.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="p-6">
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <div className="bg-gray-50 px-6 py-4 border-b border-gray-200">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-semibold text-gray-800">
                      Merchant Orders ({filteredAndSortedOrders.length})
                    </h2>
                    <div className="flex items-center gap-2">
                      {isValidatingBatches && (
                        <span className="flex items-center gap-2 text-sm text-blue-600">
                          <Loader2 className="animate-spin" size={16} />
                          Validating batches...
                        </span>
                      )}
                      {isFetchingBlitzData && (
                        <span className="flex items-center gap-2 text-sm text-purple-600">
                          <Loader2 className="animate-spin" size={16} />
                          Fetching Blitz data...
                        </span>
                      )}
                      {unassignableSelectedOrders.length > 0 && (
                        <button
                          onClick={handleBulkUnassignOrders}
                          disabled={isBulkUnassigning}
                          className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                        >
                          {isBulkUnassigning ? (
                            <><Loader2 className="animate-spin" size={16} />Unassigning...</>
                          ) : (
                            <><X size={16} />Unassign ({unassignableSelectedOrders.length})</>
                          )}
                        </button>
                      )}
                      <button
                        onClick={handleAssignOrders}
                        disabled={selectedOrders.size === 0 || isAssigning || isLoadingAttendance}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                      >
                        {isAssigning || isLoadingAttendance ? (
                          <><Loader2 className="animate-spin" size={16} />{isLoadingAttendance ? 'Checking...' : 'Assigning...'}</>
                        ) : (
                          <><Send size={16} />Assign ({selectedOrders.size})</>
                        )}
                      </button>
                      <button
                        onClick={loadOrders}
                        disabled={isLoadingOrders}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 transition-colors"
                      >
                        {isLoadingOrders ? <Loader2 className="animate-spin" size={16} /> : <RefreshCw size={16} />}
                        Refresh
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col lg:flex-row gap-3 mb-4">
                    <div className="flex-1 relative">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 pointer-events-none" size={20} />
                      <input
                        ref={searchInputRef}
                        type="text"
                        placeholder="Cari order..."
                        value={searchTerm}
                        onChange={(e) => handleSearchChange(e.target.value)}
                        className="w-full pl-10 pr-10 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                        disabled={isLoadingOrders}
                      />
                      {searchTerm && (
                        <button
                          onClick={() => handleSearchChange('')}
                          className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <select
                      value={paymentFilter}
                      onChange={(e) => handlePaymentFilter(e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm bg-white"
                      disabled={isLoadingOrders}
                    >
                      <option value="">Semua Payment Type</option>
                      {availablePaymentTypes.map(type => (
                        <option key={type} value={type}>{type.toUpperCase()}</option>
                      ))}
                    </select>

                    <select
                      value={assignmentFilter}
                      onChange={(e) => handleAssignmentFilter(e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm bg-white"
                      disabled={isLoadingOrders}
                    >
                      <option value="">Semua Status</option>
                      {assignmentStatuses.map(status => (
                        <option key={status} value={status}>{status.toUpperCase().replace('_', ' ')}</option>
                      ))}
                    </select>

                    <button
                      onClick={clearAllFilters}
                      disabled={isLoadingOrders}
                      className="flex items-center gap-2 px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors text-sm disabled:bg-gray-400"
                    >
                      <Filter size={16} />
                      Reset Filter
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  {isLoadingOrders ? (
                    <LoadingSpinner />
                  ) : ordersError ? (
                    <div className="text-center py-12 px-4">
                      <FileSpreadsheet className="mx-auto h-12 w-12 text-red-400 mb-3" />
                      <h3 className="text-sm font-medium text-gray-900 mb-1">Error Loading Orders</h3>
                      <p className="text-sm text-red-600">{ordersError}</p>
                    </div>
                  ) : paginatedOrders.length > 0 ? (
                    <>
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left">
                              <button
                                onClick={handleSelectAll}
                                disabled={selectableOrders.length === 0}
                                className="flex items-center justify-center w-5 h-5 text-blue-600 hover:text-blue-700 disabled:text-gray-400 disabled:cursor-not-allowed"
                              >
                                {selectedOrders.size === selectableOrders.length && selectableOrders.length > 0
                                  ? <CheckSquare size={20} />
                                  : <Square size={20} />}
                              </button>
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 select-none" onClick={() => handleSort('merchant_order_id')}>
                              <div className="flex items-center"><span>Order ID</span>{getSortIcon('merchant_order_id')}</div>
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 select-none" onClick={() => handleSort('consignee_name')}>
                              <div className="flex items-center"><span>Consignee</span>{getSortIcon('consignee_name')}</div>
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 select-none" onClick={() => handleSort('destination_city')}>
                              <div className="flex items-center"><span>Destination</span>{getSortIcon('destination_city')}</div>
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 select-none" onClick={() => handleSort('payment_type')}>
                              <div className="flex items-center"><span>Payment</span>{getSortIcon('payment_type')}</div>
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Batch ID</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {paginatedOrders.map((order, index) => {
                            const selectable = isOrderSelectable(order);
                            const blitzData = blitzOrdersData[order.merchant_order_id];
                            const batchId = blitzData?.batch_id;
                            const batchDriver = batchId ? batchDriverData[batchId] : null;
                            const showUnassign = canUnassign(order);
                            const orderTerminated = blitzData && isTerminalStatus(blitzData.order_status);

                            return (
                              <tr
                                key={order._id || index}
                                className={`hover:bg-gray-50 transition-colors ${!selectable && !showUnassign ? 'opacity-60 bg-gray-50' : ''}`}
                              >
                                <td className="px-4 py-3">
                                  {selectable ? (
                                    <button
                                      onClick={() => handleSelectOrder(order._id, order)}
                                      className="flex items-center justify-center w-5 h-5 text-blue-600 hover:text-blue-700"
                                    >
                                      {selectedOrders.has(order._id) ? <CheckSquare size={20} /> : <Square size={20} />}
                                    </button>
                                  ) : (
                                    <Lock
                                      className="w-5 h-5 text-gray-400"
                                      title={
                                        orderTerminated
                                          ? `Order status: ${blitzData.order_status}`
                                          : batchDriver?.driverName
                                          ? `Locked by ${batchDriver.driverName}`
                                          : 'Validating...'
                                      }
                                    />
                                  )}
                                </td>
                                <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                  <div className="max-w-xs truncate" title={order.merchant_order_id}>
                                    {order.merchant_order_id || '-'}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-900">
                                  <div className="max-w-xs truncate">{order.consignee_name || '-'}</div>
                                  <div className="text-xs text-gray-500">{order.consignee_phone || '-'}</div>
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-900">
                                  <div className="max-w-xs truncate">{order.destination_city || '-'}</div>
                                </td>
                                <td className="px-4 py-3 text-sm">
                                  <StatusBadge status={order.payment_type?.toUpperCase()} />
                                </td>
                                <td className="px-4 py-3 text-sm">
                                  {blitzData ? (
                                    <BlitzStatusBadge
                                      status={blitzData.order_status}
                                      driverName={!orderTerminated ? batchDriver?.driverName : null}
                                    />
                                  ) : (
                                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-gray-50 text-gray-800 border-gray-200">
                                      📋 Available
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-900">
                                  {batchId ? (
                                    <div className="flex flex-col gap-1">
                                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-mono font-medium bg-purple-50 text-purple-800 border border-purple-200">
                                        #{batchId}
                                      </span>
                                      {!orderTerminated && batchDriver?.isAssigned && !showUnassign && (
                                        <span className="text-xs text-red-600 font-medium">🔒 Locked</span>
                                      )}
                                      {!orderTerminated && showUnassign && (
                                        <span className="text-xs text-green-600 font-medium">✅ Your Batch</span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-gray-400 text-xs">-</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      {renderPagination()}
                    </>
                  ) : (
                    <div className="text-center py-12 px-4">
                      <FileSpreadsheet className="mx-auto h-12 w-12 text-gray-400 mb-3" />
                      <h3 className="text-sm font-medium text-gray-900 mb-1">
                        {searchTerm || paymentFilter || assignmentFilter
                          ? 'Tidak ada data yang sesuai dengan filter'
                          : 'Belum ada merchant orders'}
                      </h3>
                      <p className="text-sm text-gray-500">
                        {searchTerm || paymentFilter || assignmentFilter
                          ? 'Coba ubah atau hapus filter pencarian'
                          : 'Data merchant orders akan muncul di sini'}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}