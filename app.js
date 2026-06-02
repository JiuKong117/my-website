const formatter = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 });

const chartColors = {
  primary: '#38BDF8',
  success: '#22C55E',
  danger: '#EF4444',
  warning: '#F59E0B',
  orange: '#F97316',
  purple: '#C084FC',
  grid: 'rgba(148, 163, 184, 0.16)',
  text: '#CBD5E1',
  muted: '#94A3B8'
};

let dailyChart;
let statusChart;
let hourlyChart;

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function compactNumber(value) {
  return formatter.format(Number(value || 0));
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} HTTP ${response.status}`);
  return response.json();
}

function setServiceStatus(state, text) {
  const status = document.getElementById('serviceStatus');
  status.classList.remove('is-loading', 'is-error');
  if (state) status.classList.add(state);
  status.innerHTML = `<span class="status-dot" aria-hidden="true"></span>${text}`;
}

function renderDevice(device) {
  if (!device) return;
  setText('meterId', device.meter_id);
  setText('location', device.area_name || '--');
  setText('residents', `${device.residents || '--'} 人`);
  setText('deviceSource', device.device_source || '--');
  setText('dataWindow', `${device.data_window_start || '--'} 至 ${device.data_window_end || '--'}`);
}

function renderKpis(data) {
  const daily = data.daily_summary || {};
  const hourly = data.hourly_summary || {};
  const telemetry = data.telemetry_stats || {};
  const failedOrMissing = Number(hourly.failed_count || 0) + Number(hourly.missing_count || 0);

  setText('totalUsage', `${compactNumber((daily.total_usage_liter || 0) / 1000)} m³`);
  setText('alarmCount', compactNumber(daily.anomaly_count));
  setText('reverseLiter', `${compactNumber(telemetry.total_reverse_liter || daily.total_reverse_liter)} L`);
  setText('retryCount', compactNumber(failedOrMissing));
  setText('rawRows', compactNumber(telemetry.row_count));
  setText('eventCount', compactNumber((data.anomaly_events || []).length));
  setText('eventSummary', `${compactNumber((data.anomaly_events || []).length)} 条检测事件`);
}

function baseChartOptions() {
  return {
    backgroundColor: 'transparent',
    textStyle: {
      color: chartColors.text,
      fontFamily: '"Microsoft YaHei", "Segoe UI", Arial, sans-serif'
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(15, 23, 42, 0.96)',
      borderColor: 'rgba(148, 163, 184, 0.28)',
      borderWidth: 1,
      textStyle: { color: '#F8FAFC' },
      axisPointer: {
        lineStyle: { color: 'rgba(56, 189, 248, 0.55)' }
      }
    },
    legend: {
      top: 0,
      right: 0,
      textStyle: { color: chartColors.text }
    },
    grid: { left: 52, right: 18, top: 48, bottom: 64, containLabel: true },
    xAxis: {
      axisLine: { lineStyle: { color: chartColors.grid } },
      axisTick: { show: false },
      axisLabel: { color: chartColors.muted },
      splitLine: { show: false }
    },
    yAxis: {
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: chartColors.muted },
      splitLine: { lineStyle: { color: chartColors.grid } }
    }
  };
}

function renderDailyChart(data) {
  if (!dailyChart) {
    dailyChart = echarts.init(document.getElementById('dailyChart'));
    window.addEventListener('resize', () => dailyChart.resize());
  }

  const rows = data.daily_trend || [];
  dailyChart.setOption({
    ...baseChartOptions(),
    color: [chartColors.primary, chartColors.orange, chartColors.danger],
    tooltip: {
      ...baseChartOptions().tooltip,
      formatter: (items) => {
        const row = rows[items[0].dataIndex];
        const lines = items.map((item) => `${item.marker}${item.seriesName}: ${compactNumber(item.value)}`);
        return `<strong>${row.period_date}</strong><br>${lines.join('<br>')}`;
      }
    },
    xAxis: {
      ...baseChartOptions().xAxis,
      type: 'category',
      data: rows.map((row) => row.period_date),
      axisLabel: { color: chartColors.muted, rotate: 38, margin: 14 }
    },
    yAxis: [
      {
        ...baseChartOptions().yAxis,
        type: 'value',
        name: 'L',
        nameTextStyle: { color: chartColors.muted }
      },
      {
        ...baseChartOptions().yAxis,
        type: 'value',
        name: '记录数',
        minInterval: 1,
        nameTextStyle: { color: chartColors.muted }
      }
    ],
    series: [
      {
        name: '实际用水(L)',
        type: 'line',
        smooth: true,
        symbolSize: 5,
        lineStyle: { width: 3 },
        areaStyle: { opacity: 0.12 },
        data: rows.map((row) => row.usage_liter || 0)
      },
      {
        name: '倒流量(L)',
        type: 'bar',
        barMaxWidth: 18,
        data: rows.map((row) => row.reverse_liter || 0)
      },
      {
        name: '异常记录',
        type: 'bar',
        yAxisIndex: 1,
        barMaxWidth: 18,
        data: rows.map((row) => row.anomaly_count || 0)
      }
    ]
  });
}

function renderStatusChart(data) {
  if (!statusChart) {
    statusChart = echarts.init(document.getElementById('scenarioChart'));
    window.addEventListener('resize', () => statusChart.resize());
  }

  const daily = data.daily_summary || {};
  const telemetry = data.telemetry_stats || {};
  const detectionStats = data.detection_stats || [];

  statusChart.setOption({
    ...baseChartOptions(),
    color: [chartColors.danger, chartColors.warning, chartColors.purple, chartColors.orange, chartColors.primary],
    tooltip: {
      ...baseChartOptions().tooltip,
      formatter: (items) => {
        const lines = items.map((item) => `${item.marker}${item.seriesName}: ${compactNumber(item.value)}`);
        return `<strong>${items[0].axisValue}</strong><br>${lines.join('<br>')}`;
      }
    },
    grid: { left: 54, right: 16, top: 54, bottom: 42, containLabel: true },
    xAxis: {
      ...baseChartOptions().xAxis,
      type: 'category',
      data: ['异常记录', '上传失败', '数据缺失', '检测事件']
    },
    yAxis: {
      ...baseChartOptions().yAxis,
      type: 'value',
      minInterval: 1
    },
    series: [
      {
        name: '记录数',
        type: 'bar',
        barMaxWidth: 30,
        data: [
          daily.anomaly_count || 0,
          telemetry.failed_rows || daily.failed_count || 0,
          telemetry.missing_rows || daily.missing_count || 0,
          (data.anomaly_events || []).length
        ]
      },
      {
        name: '覆盖行数',
        type: 'bar',
        barMaxWidth: 30,
        data: [
          detectionStats.reduce((sum, row) => sum + Number(row.affected_rows || 0), 0),
          0,
          0,
          detectionStats.reduce((sum, row) => sum + Number(row.event_count || 0), 0)
        ]
      }
    ]
  });
}

function renderHourlyChart(rows) {
  if (!hourlyChart) {
    hourlyChart = echarts.init(document.getElementById('hourlyChart'));
    window.addEventListener('resize', () => hourlyChart.resize());
  }

  const labels = rows.map((row) => row.period_start.slice(5, 16));

  hourlyChart.setOption({
    ...baseChartOptions(),
    color: [chartColors.primary, chartColors.orange, chartColors.danger, chartColors.purple, chartColors.warning],
    tooltip: {
      ...baseChartOptions().tooltip,
      formatter: (items) => {
        const lines = items.map((item) => `${item.marker}${item.seriesName}: ${compactNumber(item.value)}`);
        const row = rows[items[0].dataIndex];
        return `<strong>${row.period_start}</strong><br>${lines.join('<br>')}`;
      }
    },
    dataZoom: [
      { type: 'inside', start: 0, end: 100 },
      {
        type: 'slider',
        height: 20,
        bottom: 10,
        borderColor: 'rgba(148, 163, 184, 0.24)',
        fillerColor: 'rgba(56, 189, 248, 0.18)',
        handleStyle: { color: chartColors.primary },
        textStyle: { color: chartColors.muted }
      }
    ],
    grid: { left: 52, right: 48, top: 50, bottom: 78, containLabel: true },
    xAxis: {
      ...baseChartOptions().xAxis,
      type: 'category',
      data: labels,
      axisLabel: { color: chartColors.muted, rotate: 45, margin: 12 }
    },
    yAxis: [
      {
        ...baseChartOptions().yAxis,
        type: 'value',
        name: 'L',
        nameTextStyle: { color: chartColors.muted }
      },
      {
        ...baseChartOptions().yAxis,
        type: 'value',
        name: '记录数',
        minInterval: 1,
        nameTextStyle: { color: chartColors.muted }
      },
      {
        ...baseChartOptions().yAxis,
        type: 'value',
        name: '状态',
        offset: 38,
        nameTextStyle: { color: chartColors.muted }
      }
    ],
    series: [
      {
        name: '实际用水(L)',
        type: 'line',
        smooth: true,
        symbol: 'none',
        lineStyle: { width: 2 },
        areaStyle: { opacity: 0.08 },
        data: rows.map((row) => row.usage_liter || 0)
      },
      {
        name: '倒流量(L)',
        type: 'bar',
        yAxisIndex: 0,
        barMaxWidth: 14,
        data: rows.map((row) => row.reverse_liter || 0)
      },
      {
        name: '异常记录',
        type: 'bar',
        yAxisIndex: 1,
        barMaxWidth: 14,
        data: rows.map((row) => row.anomaly_count || 0)
      },
      {
        name: '失败/缺失',
        type: 'bar',
        yAxisIndex: 1,
        barMaxWidth: 14,
        data: rows.map((row) => Number(row.failed_count || 0) + Number(row.missing_count || 0))
      },
      {
        name: '平均信号(dBm)',
        type: 'line',
        yAxisIndex: 2,
        smooth: true,
        symbol: 'none',
        lineStyle: { width: 2 },
        data: rows.map((row) => row.avg_rssi_dbm || 0)
      },
      {
        name: '平均电量(%)',
        type: 'line',
        yAxisIndex: 2,
        smooth: true,
        symbol: 'none',
        lineStyle: { width: 2 },
        data: rows.map((row) => row.avg_battery_percent || 0)
      }
    ]
  });
}

async function loadHourly() {
  const data = await fetchJson('/api/hourly');
  renderHourlyChart(data.rows || []);
}

function eventClass(alarmType) {
  const classes = {
    倒流异常: 'event-reverse',
    信号弱: 'event-weak',
    通信失败: 'event-comm',
    低电量: 'event-battery'
  };
  return classes[alarmType] || 'event-default';
}

function renderEvents(events) {
  const body = document.getElementById('eventsBody');
  body.innerHTML = (events || [])
    .map(
      (event) => `
        <tr>
          <td>${event.detection_id}</td>
          <td><span class="event-type ${eventClass(event.alarm_type)}">${event.alarm_type}</span></td>
          <td>${event.start_time}</td>
          <td>${event.end_time}</td>
          <td>${compactNumber(event.affected_rows)}</td>
          <td>${compactNumber(event.reverse_liter)}</td>
          <td>${compactNumber(event.confidence)}</td>
          <td>${event.detection_basis}</td>
        </tr>
      `
    )
    .join('');
}

function renderRecords(records, alarmType) {
  setText('recordSummary', `${alarmType || '全部异常'}：显示 ${records.length} 条上报记录`);
  const body = document.getElementById('recordsBody');
  body.innerHTML = records
    .map(
      (record) => `
        <tr>
          <td>${record.timestamp_utc}</td>
          <td><span class="event-type ${eventClass(record.detected_alarm_type)}">${record.detected_alarm_type}</span></td>
          <td>${compactNumber(record.flow_lpm)}</td>
          <td>${compactNumber(record.delta_liter)}</td>
          <td>${compactNumber(record.reverse_liter)}</td>
          <td>${compactNumber(record.battery_percent)}</td>
          <td>${record.rssi_dbm}</td>
          <td>${record.upload_status}</td>
          <td>${record.data_status}</td>
        </tr>
      `
    )
    .join('');
}

async function loadAnomalyRecords(alarmType = '') {
  const params = new URLSearchParams({ limit: '200' });
  if (alarmType) params.set('alarm_type', alarmType);
  setText('recordSummary', '正在加载异常上报记录');
  const data = await fetchJson(`/api/anomaly-records?${params.toString()}`);
  renderRecords(data.rows || [], alarmType);
}

function bindControls() {
  const alarmFilter = document.getElementById('alarmFilter');
  if (!alarmFilter) return;
  alarmFilter.addEventListener('change', (event) => {
    loadAnomalyRecords(event.target.value).catch((error) => {
      setText('recordSummary', '异常上报记录加载失败');
      console.error(error);
    });
  });
}

async function boot() {
  setServiceStatus('is-loading', '连接中');

  try {
    bindControls();
    const data = await fetchJson('/api/overview');

    setServiceStatus('', '已连接');
    renderDevice(data.device);
    renderKpis(data);
    renderDailyChart(data);
    renderStatusChart(data);
    renderEvents(data.anomaly_events);
    await Promise.all([loadHourly(), loadAnomalyRecords('')]);
  } catch (error) {
    setServiceStatus('is-error', '连接失败');
    console.error(error);
  }
}

boot();
