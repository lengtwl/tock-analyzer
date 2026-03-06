// ==================== 数据管理 ====================
const DataManager = {
    STORAGE_KEY: 'stock_portfolio_data',
    HISTORY_KEY: 'stock_trade_history',
    
    getPortfolio() {
        const data = localStorage.getItem(this.STORAGE_KEY);
        return data ? JSON.parse(data) : [];
    },
    
    savePortfolio(portfolio) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(portfolio));
    },
    
    getHistory() {
        const data = localStorage.getItem(this.HISTORY_KEY);
        return data ? JSON.parse(data) : [];
    },
    
    saveHistory(history) {
        localStorage.setItem(this.HISTORY_KEY, JSON.stringify(history));
    },
    
    addTrade(trade) {
        const history = this.getHistory();
        history.unshift({
            ...trade,
            id: Date.now(),
            time: new Date().toISOString()
        });
        // 保留最近100条记录
        if (history.length > 100) {
            history.pop();
        }
        this.saveHistory(history);
    }
};

// ==================== 全局状态 ====================
let currentView = 'list';
let allocationChart = null;
let pnlChart = null;
let monthlyChart = null;

// ==================== 初始化 ====================
document.addEventListener('DOMContentLoaded', function() {
    initNavigation();
    initDateInputs();
    refreshAll();
    
    // 设置默认日期
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('trade-end-date').value = today;
});

// ==================== 导航 ====================
function initNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
        item.addEventListener('click', function(e) {
            e.preventDefault();
            const page = this.dataset.page;
            switchPage(page);
            
            navItems.forEach(nav => nav.classList.remove('active'));
            this.classList.add('active');
        });
    });
}

function switchPage(page) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(page + '-page').classList.add('active');
    
    const titles = {
        'dashboard': '📈 投资组合总览',
        'portfolio': '💼 持仓管理',
        'calculator': '🧮 收益计算器',
        'trade': '📝 交易记录',
        'analysis': '📊 盈亏分析'
    };
    document.getElementById('page-title').textContent = titles[page];
    
    // 页面特定初始化
    if (page === 'dashboard') {
        updateDashboard();
    } else if (page === 'portfolio') {
        renderPortfolio();
    } else if (page === 'calculator') {
        updateCalcSelects();
    } else if (page === 'trade') {
        renderTrades();
    } else if (page === 'analysis') {
        updateAnalysis();
    }
}

// ==================== 数据更新 ====================
function refreshAll() {
    updateDashboard();
    renderPortfolio();
    updateCalcSelects();
}

function updateDashboard() {
    const portfolio = DataManager.getPortfolio();
    
    let totalAssets = 0;
    let totalCost = 0;
    let dailyPnl = 0;
    
    portfolio.forEach(stock => {
        const marketValue = stock.current * stock.qty;
        const costValue = stock.cost * stock.qty;
        totalAssets += marketValue;
        totalCost += costValue;
        
        if (stock.prev) {
            dailyPnl += (stock.current - stock.prev) * stock.qty;
        }
    });
    
    const totalPnl = totalAssets - totalCost;
    const totalPnlRate = totalCost > 0 ? (totalPnl / totalCost * 100) : 0;
    const dailyPnlRate = totalAssets > 0 ? (dailyPnl / totalAssets * 100) : 0;
    
    // 更新统计卡片
    document.getElementById('total-assets').textContent = formatMoney(totalAssets);
    document.getElementById('total-cost').textContent = formatMoney(totalCost);
    
    const pnlEl = document.getElementById('total-pnl');
    pnlEl.textContent = formatMoney(totalPnl);
    pnlEl.className = 'stat-value ' + (totalPnl >= 0 ? 'positive' : 'negative');
    
    const pnlRateEl = document.getElementById('total-pnl-rate');
    pnlRateEl.textContent = (totalPnl >= 0 ? '+' : '') + totalPnlRate.toFixed(2) + '%';
    pnlRateEl.className = 'stat-change ' + (totalPnl >= 0 ? 'positive-bg' : 'negative-bg');
    
    const dailyEl = document.getElementById('daily-pnl');
    dailyEl.textContent = formatMoney(dailyPnl);
    dailyEl.className = 'stat-value ' + (dailyPnl >= 0 ? 'positive' : 'negative');
    
    const dailyRateEl = document.getElementById('daily-pnl-rate');
    dailyRateEl.textContent = (dailyPnl >= 0 ? '+' : '') + dailyPnlRate.toFixed(2) + '%';
    dailyRateEl.className = 'stat-change ' + (dailyPnl >= 0 ? 'positive-bg' : 'negative-bg');
    
    // 更新图表
    updateCharts(portfolio);
    
    // 更新最近交易
    renderRecentTrades();
}

// ==================== 图表 ====================
function updateCharts(portfolio) {
    updateAllocationChart(portfolio);
    updatePnlChart(portfolio);
}

function updateAllocationChart(portfolio) {
    const ctx = document.getElementById('allocationChart').getContext('2d');
    
    const labels = portfolio.map(s => s.name);
    const data = portfolio.map(s => s.current * s.qty);
    const colors = generateColors(portfolio.length);
    
    if (allocationChart) {
        allocationChart.destroy();
    }
    
    allocationChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: colors,
                borderWidth: 2,
                borderColor: '#fff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    position: 'right',
                    labels: {
                        boxWidth: 12,
                        padding: 10,
                        font: { size: 11 }
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const value = context.raw;
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const percentage = total > 0 ? (value / total * 100).toFixed(1) : 0;
                            return `${context.label}: ${formatMoney(value)} (${percentage}%)`;
                        }
                    }
                }
            }
        }
    });
}

function updatePnlChart(portfolio) {
    const ctx = document.getElementById('pnlChart').getContext('2d');
    
    const profitable = portfolio.filter(s => s.current > s.cost);
    const losing = portfolio.filter(s => s.current <= s.cost);
    
    const profitAmount = profitable.reduce((sum, s) => sum + (s.current - s.cost) * s.qty, 0);
    const lossAmount = losing.reduce((sum, s) => sum + (s.current - s.cost) * s.qty, 0);
    
    if (pnlChart) {
        pnlChart.destroy();
    }
    
    pnlChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: portfolio.map(s => s.name),
            datasets: [{
                label: '盈亏金额',
                data: portfolio.map(s => (s.current - s.cost) * s.qty),
                backgroundColor: portfolio.map(s => s.current >= s.cost ? '#4CAF50' : '#f44336'),
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return '盈亏: ' + formatMoney(context.raw);
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return formatMoney(value);
                        }
                    }
                }
            }
        }
    });
}

function generateColors(count) {
    const colors = [
        '#2196F3', '#4CAF50', '#FF9800', '#f44336', '#9c27b0',
        '#00bcd4', '#ffeb3b', '#795548', '#607d8b', '#e91e63'
    ];
    const result = [];
    for (let i = 0; i < count; i++) {
        result.push(colors[i % colors.length]);
    }
    return result;
}

// ==================== 持仓管理 ====================
function renderPortfolio() {
    const portfolio = DataManager.getPortfolio();
    const container = document.getElementById('portfolio-content');
    const searchTerm = document.getElementById('stock-search').value.toLowerCase();
    
    const filtered = portfolio.filter(s => 
        s.name.toLowerCase().includes(searchTerm) || 
        (s.code && s.code.toLowerCase().includes(searchTerm))
    );
    
    if (filtered.length === 0) {
        container.innerHTML = '<div class="empty-state"><i class="fas fa-inbox"></i><p>暂无持仓数据</p></div>';
        return;
    }
    
    if (currentView === 'list') {
        renderListView(filtered);
    } else {
        renderGridView(filtered);
    }
}

function renderListView(portfolio) {
    const container = document.getElementById('portfolio-content');
    let html = '<div class="portfolio-list">';
    
    portfolio.forEach((stock, index) => {
        const pnl = (stock.current - stock.cost) * stock.qty;
        const pnlRate = stock.cost > 0 ? ((stock.current - stock.cost) / stock.cost * 100) : 0;
        const marketValue = stock.current * stock.qty;
        
        html += `
            <div class="portfolio-item">
                <div class="stock-info">
                    <div class="stock-name">${stock.name}</div>
                    <div class="stock-code">${stock.code || '--'}</div>
                </div>
                <div class="stock-qty">${stock.qty} 股</div>
                <div class="stock-prices">
                    <div>成本: ¥${stock.cost.toFixed(3)}</div>
                    <div>现价: ¥${stock.current.toFixed(3)}</div>
                    <div style="font-size:0.8rem;color:#999">市值: ${formatMoney(marketValue)}</div>
                </div>
                <div class="stock-pnl">
                    <div class="${pnl >= 0 ? 'positive' : 'negative'}">${formatMoney(pnl)}</div>
                    <div class="${pnl >= 0 ? 'positive' : 'negative'}" style="font-size:0.8rem">${pnlRate >= 0 ? '+' : ''}${pnlRate.toFixed(2)}%</div>
                </div>
                <div class="stock-actions">
                    <button class="btn-edit" onclick="editStock(${index})">编辑</button>
                    <button class="btn-delete" onclick="deleteStock(${index})">删除</button>
                </div>
            </div>
        `;
    });
    
    html += '</div>';
    container.innerHTML = html;
}

function renderGridView(portfolio) {
    const container = document.getElementById('portfolio-content');
    let html = '<div class="portfolio-grid">';
    
    portfolio.forEach((stock, index) => {
        const pnl = (stock.current - stock.cost) * stock.qty;
        const pnlRate = stock.cost > 0 ? ((stock.current - stock.cost) / stock.cost * 100) : 0;
        const marketValue = stock.current * stock.qty;
        const costValue = stock.cost * stock.qty;
        
        html += `
            <div class="stock-card">
                <div class="stock-card-header">
                    <div class="stock-card-title">
                        <span class="name">${stock.name}</span>
                        <span class="code">${stock.code || '--'}</span>
                    </div>
                    <div class="stock-card-pnl">
                        <div class="amount ${pnl >= 0 ? 'positive' : 'negative'}">${formatMoney(pnl)}</div>
                        <div class="rate ${pnl >= 0 ? 'positive' : 'negative'}">${pnlRate >= 0 ? '+' : ''}${pnlRate.toFixed(2)}%</div>
                    </div>
                </div>
                <div class="stock-card-body">
                    <div class="stock-card-item">
                        <span class="label">持仓数量</span>
                        <span class="value">${stock.qty} 股</span>
                    </div>
                    <div class="stock-card-item">
                        <span class="label">成本价</span>
                        <span class="value">¥${stock.cost.toFixed(3)}</span>
                    </div>
                    <div class="stock-card-item">
                        <span class="label">当前价</span>
                        <span class="value">¥${stock.current.toFixed(3)}</span>
                    </div>
                    <div class="stock-card-item">
                        <span class="label">市值</span>
                        <span class="value">${formatMoney(marketValue)}</span>
                    </div>
                </div>
                <div class="stock-card-footer">
                    <button onclick="editStock(${index})">编辑</button>
                    <button onclick="deleteStock(${index})">删除</button>
                </div>
            </div>
        `;
    });
    
    html += '</div>';
    container.innerHTML = html;
}

function toggleView(view) {
    currentView = view;
    document.querySelectorAll('.view-toggle button').forEach(btn => {
        btn.classList.remove('active');
    });
    event.target.closest('button').classList.add('active');
    renderPortfolio();
}

function filterStocks() {
    renderPortfolio();
}

// ==================== 股票操作 ====================
function showAddStockModal() {
    document.getElementById('addStockModal').classList.add('active');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
}

function addStock() {
    const name = document.getElementById('stock-name').value.trim();
    const code = document.getElementById('stock-code').value.trim();
    const qty = parseInt(document.getElementById('stock-qty').value) || 0;
    const cost = parseFloat(document.getElementById('stock-cost').value) || 0;
    let current = parseFloat(document.getElementById('stock-current').value) || 0;
    const prev = parseFloat(document.getElementById('stock-prev').value) || 0;
    
    if (!name || qty <= 0 || cost <= 0) {
        showToast('请填写完整信息', 'error');
        return;
    }
    
    if (current <= 0) current = cost;
    
    const portfolio = DataManager.getPortfolio();
    portfolio.push({
        name,
        code,
        qty,
        cost,
        current,
        prev
    });
    
    DataManager.savePortfolio(portfolio);
    DataManager.addTrade({
        stock: name,
        type: '买入',
        qty: qty,
        price: cost,
        amount: cost * qty,
        fee: 0,
        pnl: 0
    });
    
    closeModal('addStockModal');
    clearAddStockForm();
    refreshAll();
    showToast('添加成功', 'success');
}

function clearAddStockForm() {
    document.getElementById('stock-name').value = '';
    document.getElementById('stock-code').value = '';
    document.getElementById('stock-qty').value = '';
    document.getElementById('stock-cost').value = '';
    document.getElementById('stock-current').value = '';
    document.getElementById('stock-prev').value = '';
}

function editStock(index) {
    const portfolio = DataManager.getPortfolio();
    const stock = portfolio[index];
    
    document.getElementById('edit-stock-id').value = index;
    document.getElementById('edit-stock-name').value = stock.name;
    document.getElementById('edit-stock-qty').value = stock.qty;
    document.getElementById('edit-stock-cost').value = stock.cost;
    document.getElementById('edit-stock-current').value = stock.current;
    document.getElementById('edit-stock-prev').value = stock.prev || '';
    
    document.getElementById('editStockModal').classList.add('active');
}

function updateStock() {
    const index = parseInt(document.getElementById('edit-stock-id').value);
    const qty = parseInt(document.getElementById('edit-stock-qty').value) || 0;
    const cost = parseFloat(document.getElementById('edit-stock-cost').value) || 0;
    const current = parseFloat(document.getElementById('edit-stock-current').value) || 0;
    const prev = parseFloat(document.getElementById('edit-stock-prev').value) || 0;
    
    if (qty <= 0 || cost <= 0) {
        showToast('请填写有效数据', 'error');
        return;
    }
    
    const portfolio = DataManager.getPortfolio();
    portfolio[index].qty = qty;
    portfolio[index].cost = cost;
    portfolio[index].current = current;
    portfolio[index].prev = prev;
    
    DataManager.savePortfolio(portfolio);
    closeModal('editStockModal');
    refreshAll();
    showToast('更新成功', 'success');
}

function deleteStock(index) {
    if (!confirm('确定要删除这只股票吗？')) return;
    
    const portfolio = DataManager.getPortfolio();
    portfolio.splice(index, 1);
    DataManager.savePortfolio(portfolio);
    refreshAll();
    showToast('删除成功', 'success');
}

// ==================== 批量导入 ====================
function showImportModal() {
    document.getElementById('importModal').classList.add('active');
}

function importStocks() {
    const data = document.getElementById('import-data').value.trim();
    if (!data) {
        showToast('请输入数据', 'error');
        return;
    }
    
    const portfolio = DataManager.getPortfolio();
    let count = 0;
    
    data.split('\n').forEach(line => {
        const parts = line.split(',').map(p => p.trim());
        if (parts.length >= 3) {
            const name = parts[0];
            const qty = parseInt(parts[1]) || 0;
            const cost = parseFloat(parts[2]) || 0;
            const current = parseFloat(parts[3]) || cost;
            const prev = parseFloat(parts[4]) || 0;
            
            if (name && qty > 0 && cost > 0) {
                const existing = portfolio.find(s => s.name === name);
                if (existing) {
                    existing.qty = qty;
                    existing.cost = cost;
                    existing.current = current;
                    if (prev) existing.prev = prev;
                } else {
                    portfolio.push({ name, code: '', qty, cost, current, prev });
                }
                count++;
            }
        }
    });
    
    DataManager.savePortfolio(portfolio);
    closeModal('importModal');
    document.getElementById('import-data').value = '';
    refreshAll();
    showToast(`成功导入 ${count} 只股票`, 'success');
}

function exportData() {
    const portfolio = DataManager.getPortfolio();
    let csv = '股票名称,数量,成本价,当前价,盈亏\n';
    
    portfolio.forEach(s => {
        const pnl = (s.current - s.cost) * s.qty;
        csv += `${s.name},${s.qty},${s.cost},${s.current},${pnl}\n`;
    });
    
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `持仓数据_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    showToast('导出成功', 'success');
}

// ==================== 计算器 ====================
function updateCalcSelects() {
    const portfolio = DataManager.getPortfolio();
    const tStock = document.getElementById('t-stock');
    const coverStock = document.getElementById('cover-stock');
    
    const options = portfolio.map((s, i) => 
        `<option value="${i}">${s.name} (${s.qty}股)</option>`
    ).join('');
    
    tStock.innerHTML = '<option value="">-- 选择股票 --</option>' + options;
    coverStock.innerHTML = '<option value="">-- 选择股票 --</option>' + options;
}

function fillT0Data() {
    const index = document.getElementById('t-stock').value;
    if (index === '') return;
    
    const portfolio = DataManager.getPortfolio();
    const stock = portfolio[index];
    
    document.getElementById('t-sell').value = stock.current.toFixed(3);
    document.getElementById('t-buy').value = (stock.current * 0.99).toFixed(3);
}

function fillCoverData() {
    const index = document.getElementById('cover-stock').value;
    if (index === '') return;
    
    const portfolio = DataManager.getPortfolio();
    const stock = portfolio[index];
    
    document.getElementById('cover-price').value = (stock.current * 0.95).toFixed(3);
}

function calculateTrade() {
    const name = document.getElementById('calc-name').value || '未命名';
    const buyPrice = parseFloat(document.getElementById('calc-buy-price').value) || 0;
    const buyQty = parseInt(document.getElementById('calc-buy-qty').value) || 0;
    const sellPrice = parseFloat(document.getElementById('calc-sell-price').value) || 0;
    const sellQty = parseInt(document.getElementById('calc-sell-qty').value) || 0;
    const fee = parseFloat(document.getElementById('calc-fee').value) || 0;
    
    const buyAmount = buyPrice * buyQty;
    const sellAmount = sellPrice * sellQty;
    const totalFee = (buyQty > 0 ? fee : 0) + (sellQty > 0 ? fee : 0);
    const netPnl = sellAmount - buyAmount - totalFee;
    
    const resultHtml = `
        <div class="calc-result-item">
            <span class="label">股票:</span>
            <span class="value">${name}</span>
        </div>
        <div class="calc-result-item">
            <span class="label">买入金额:</span>
            <span class="value">${formatMoney(buyAmount)}</span>
        </div>
        <div class="calc-result-item">
            <span class="label">卖出金额:</span>
            <span class="value">${formatMoney(sellAmount)}</span>
        </div>
        <div class="calc-result-item">
            <span class="label">手续费:</span>
            <span class="value">${formatMoney(totalFee)}</span>
        </div>
        <div class="calc-result-item">
            <span class="label">净盈亏:</span>
            <span class="value ${netPnl >= 0 ? 'positive' : 'negative'}">${formatMoney(netPnl)}</span>
        </div>
    `;
    
    document.getElementById('calc-result').innerHTML = resultHtml;
    document.getElementById('calc-result').style.display = 'block';
    
    // 添加到历史
    DataManager.addTrade({
        stock: name,
        type: '普通交易',
        qty: sellQty || buyQty,
        price: sellPrice || buyPrice,
        amount: sellAmount || buyAmount,
        fee: totalFee,
        pnl: netPnl
    });
}

function calculateT0() {
    const index = document.getElementById('t-stock').value;
    if (index === '') {
        showToast('请选择股票', 'error');
        return;
    }
    
    const portfolio = DataManager.getPortfolio();
    const stock = portfolio[index];
    
    const qty = parseInt(document.getElementById('t-qty').value) || 0;
    const sellPrice = parseFloat(document.getElementById('t-sell').value) || 0;
    const buyPrice = parseFloat(document.getElementById('t-buy').value) || 0;
    const fee = parseFloat(document.getElementById('t-fee').value) || 0;
    
    const spreadProfit = (sellPrice - buyPrice) * qty;
    const totalFee = fee * 2;
    const netProfit = spreadProfit - totalFee;
    const newCost = (stock.cost * stock.qty - sellPrice * qty + buyPrice * qty) / stock.qty;
    
    const resultHtml = `
        <div class="calc-result-item">
            <span class="label">股票:</span>
            <span class="value">${stock.name}</span>
        </div>
        <div class="calc-result-item">
            <span class="label">做T数量:</span>
            <span class="value">${qty} 股</span>
        </div>
        <div class="calc-result-item">
            <span class="label">价差收益:</span>
            <span class="value">${formatMoney(spreadProfit)}</span>
        </div>
        <div class="calc-result-item">
            <span class="label">手续费:</span>
            <span class="value">${formatMoney(totalFee)}</span>
        </div>
        <div class="calc-result-item">
            <span class="label">净收益:</span>
            <span class="value ${netProfit >= 0 ? 'positive' : 'negative'}">${formatMoney(netProfit)}</span>
        </div>
        <div class="calc-result-item">
            <span class="label">新成本价:</span>
            <span class="value">¥${newCost.toFixed(3)}</span>
        </div>
        <div class="calc-result-item">
            <span class="label">降低成本:</span>
            <span class="value ${newCost < stock.cost ? 'positive' : 'negative'}">¥${(stock.cost - newCost).toFixed(3)}</span>
        </div>
    `;
    
    document.getElementById('t-result').innerHTML = resultHtml;
    document.getElementById('t-result').style.display = 'block';
    
    DataManager.addTrade({
        stock: stock.name,
        type: '做T',
        qty: qty,
        price: sellPrice,
        amount: sellPrice * qty,
        fee: totalFee,
        pnl: netProfit
    });
}

function calculateCover() {
    const index = document.getElementById('cover-stock').value;
    if (index === '') {
        showToast('请选择股票', 'error');
        return;
    }
    
    const portfolio = DataManager.getPortfolio();
    const stock = portfolio[index];
    
    const price = parseFloat(document.getElementById('cover-price').value) || 0;
    const qty = parseInt(document.getElementById('cover-qty').value) || 0;
    const fee = parseFloat(document.getElementById('cover-fee').value) || 0;
    
    const oldCost = stock.cost * stock.qty;
    const newCost = price * qty;
    const totalQty = stock.qty + qty;
    const avgPrice = (oldCost + newCost + fee) / totalQty;
    
    const resultHtml = `
        <div class="calc-result-item">
            <span class="label">股票:</span>
            <span class="value">${stock.name}</span>
        </div>
        <div class="calc-result-item">
            <span class="label">原持仓:</span>
            <span class="value">${stock.qty} 股 @ ¥${stock.cost.toFixed(3)}</span>
        </div>
        <div class="calc-result-item">
            <span class="label">补仓:</span>
            <span class="value">${qty} 股 @ ¥${price.toFixed(3)}</span>
        </div>
        <div class="calc-result-item">
            <span class="label">补仓金额:</span>
            <span class="value">${formatMoney(newCost)}</span>
        </div>
        <div class="calc-result-item">
            <span class="label">新持仓:</span>
            <span class="value">${totalQty} 股</span>
        </div>
        <div class="calc-result-item">
            <span class="label">新成本价:</span>
            <span class="value">¥${avgPrice.toFixed(3)}</span>
        </div>
        <div class="calc-result-item">
            <span class="label">降低成本:</span>
            <span class="value ${avgPrice < stock.cost ? 'positive' : 'negative'}">¥${(stock.cost - avgPrice).toFixed(3)}</span>
        </div>
    `;
    
    document.getElementById('cover-result').innerHTML = resultHtml;
    document.getElementById('cover-result').style.display = 'block';
    
    DataManager.addTrade({
        stock: stock.name,
        type: '补仓',
        qty: qty,
        price: price,
        amount: newCost,
        fee: fee,
        pnl: 0
    });
}

// ==================== 交易记录 ====================
function initDateInputs() {
    const today = new Date().toISOString().split('T')[0];
    const lastMonth = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    
    document.getElementById('trade-start-date').value = lastMonth;
    document.getElementById('trade-end-date').value = today;
}

function renderTrades() {
    const history = DataManager.getHistory();
    const tbody = document.getElementById('trades-body');
    
    if (history.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty">暂无交易记录</td></tr>';
        return;
    }
    
    tbody.innerHTML = history.map(trade => `
        <tr>
            <td>${formatDate(trade.time)}</td>
            <td>${trade.stock}</td>
            <td>${trade.type}</td>
            <td>${trade.qty}</td>
            <td>¥${trade.price.toFixed(3)}</td>
            <td>${formatMoney(trade.amount)}</td>
            <td>${formatMoney(trade.fee)}</td>
            <td class="${trade.pnl >= 0 ? 'positive' : 'negative'}">${formatMoney(trade.pnl)}</td>
        </tr>
    `).join('');
}

function filterTrades() {
    const startDate = document.getElementById('trade-start-date').value;
    const endDate = document.getElementById('trade-end-date').value;
    const type = document.getElementById('trade-type-filter').value;
    
    let history = DataManager.getHistory();
    
    if (startDate) {
        history = history.filter(t => t.time >= startDate);
    }
    if (endDate) {
        history = history.filter(t => t.time <= endDate + 'T23:59:59');
    }
    if (type) {
        history = history.filter(t => t.type === type);
    }
    
    const tbody = document.getElementById('trades-body');
    if (history.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty">没有找到匹配的记录</td></tr>';
        return;
    }
    
    tbody.innerHTML = history.map(trade => `
        <tr>
            <td>${formatDate(trade.time)}</td>
            <td>${trade.stock}</td>
            <td>${trade.type}</td>
            <td>${trade.qty}</td>
            <td>¥${trade.price.toFixed(3)}</td>
            <td>${formatMoney(trade.amount)}</td>
            <td>${formatMoney(trade.fee)}</td>
            <td class="${trade.pnl >= 0 ? 'positive' : 'negative'}">${formatMoney(trade.pnl)}</td>
        </tr>
    `).join('');
}

function renderRecentTrades() {
    const history = DataManager.getHistory().slice(0, 5);
    const tbody = document.getElementById('recent-trades-body');
    
    if (history.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty">暂无交易记录</td></tr>';
        return;
    }
    
    tbody.innerHTML = history.map(trade => `
        <tr>
            <td>${formatDateTime(trade.time)}</td>
            <td>${trade.stock}</td>
            <td>${trade.type}</td>
            <td>${trade.qty}</td>
            <td>¥${trade.price.toFixed(3)}</td>
            <td class="${trade.pnl >= 0 ? 'positive' : 'negative'}">${formatMoney(trade.pnl)}</td>
        </tr>
    `).join('');
}

// ==================== 盈亏分析 ====================
function updateAnalysis() {
    const portfolio = DataManager.getPortfolio();
    const history = DataManager.getHistory();
    
    // 月度盈亏图表
    updateMonthlyChart(history);
    
    // 个股盈亏排行
    const rankingList = document.getElementById('stock-ranking');
    const sorted = [...portfolio].sort((a, b) => {
        const pnlA = (a.current - a.cost) * a.qty;
        const pnlB = (b.current - b.cost) * b.qty;
        return pnlB - pnlA;
    });
    
    rankingList.innerHTML = sorted.map((stock, index) => {
        const pnl = (stock.current - stock.cost) * stock.qty;
        const rankClass = index === 0 ? 'top1' : index === 1 ? 'top2' : index === 2 ? 'top3' : 'normal';
        return `
            <div class="ranking-item">
                <div class="ranking-index ${rankClass}">${index + 1}</div>
                <div class="ranking-name">${stock.name}</div>
                <div class="ranking-value ${pnl >= 0 ? 'positive' : 'negative'}">${formatMoney(pnl)}</div>
            </div>
        `;
    }).join('');
    
    // 交易统计
    const totalTrades = history.length;
    const profitTrades = history.filter(t => t.pnl > 0).length;
    const lossTrades = history.filter(t => t.pnl < 0).length;
    const totalPnl = history.reduce((sum, t) => sum + t.pnl, 0);
    
    document.getElementById('trade-stats').innerHTML = `
        <div class="stat-detail-item">
            <div class="number ${totalPnl >= 0 ? 'positive' : 'negative'}">${formatMoney(totalPnl)}</div>
            <div class="label">累计盈亏</div>
        </div>
        <div class="stat-detail-item">
            <div class="number">${totalTrades}</div>
            <div class="label">总交易次数</div>
        </div>
        <div class="stat-detail-item">
            <div class="number positive">${profitTrades}</div>
            <div class="label">盈利次数</div>
        </div>
        <div class="stat-detail-item">
            <div class="number negative">${lossTrades}</div>
            <div class="label">亏损次数</div>
        </div>
    `;
}

function updateMonthlyChart(history) {
    const ctx = document.getElementById('monthlyChart').getContext('2d');
    
    // 按月份分组计算盈亏
    const monthlyData = {};
    history.forEach(trade => {
        const month = trade.time.substring(0, 7);
        if (!monthlyData[month]) monthlyData[month] = 0;
        monthlyData[month] += trade.pnl;
    });
    
    // 获取最近6个月
    const months = Object.keys(monthlyData).sort().slice(-6);
    const data = months.map(m => monthlyData[m]);
    
    if (monthlyChart) {
        monthlyChart.destroy();
    }
    
    monthlyChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: months,
            datasets: [{
                label: '月度盈亏',
                data: data,
                borderColor: '#2196F3',
                backgroundColor: 'rgba(33, 150, 243, 0.1)',
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return '盈亏: ' + formatMoney(context.raw);
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return formatMoney(value);
                        }
                    }
                }
            }
        }
    });
}

// ==================== 工具函数 ====================
function formatMoney(amount) {
    if (amount === undefined || amount === null) return '¥0.00';
    const prefix = amount >= 0 ? '¥' : '-¥';
    return prefix + Math.abs(amount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(isoString) {
    if (!isoString) return '--';
    return isoString.substring(0, 10);
}

function formatDateTime(isoString) {
    if (!isoString) return '--';
    const date = new Date(isoString);
    return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = 'toast ' + type;
    toast.classList.add('active');
    
    setTimeout(() => {
        toast.classList.remove('active');
    }, 3000);
}

// ==================== 键盘快捷键 ====================
document.addEventListener('keydown', function(e) {
    // ESC 关闭弹窗
    if (e.key === 'Escape') {
        document.querySelectorAll('.modal.active').forEach(modal => {
            modal.classList.remove('active');
        });
    }
});

// 点击弹窗外部关闭
document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', function(e) {
        if (e.target === this) {
            this.classList.remove('active');
        }
    });
});
