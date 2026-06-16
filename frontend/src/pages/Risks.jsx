import React, { useEffect, useState } from 'react';
import { Tabs, Table, Card, Statistic, Row, Col, Tag, Badge, Button, Space, message, Progress } from 'antd';
import { WarningOutlined, ExclamationCircleOutlined, ReloadOutlined } from '@ant-design/icons';
import { riskApi } from '../api';

const Risks = () => {
  const [dashboard, setDashboard] = useState({});
  const [behindOrders, setBehindOrders] = useState([]);
  const [atRiskOrders, setAtRiskOrders] = useState([]);
  const [reworkRisks, setReworkRisks] = useState([]);
  const [stockRisks, setStockRisks] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [dashRes, alertRes] = await Promise.all([
        riskApi.dashboard(),
        riskApi.alerts(),
      ]);
      setDashboard(dashRes || {});
      setBehindOrders(dashRes?.behind_orders || []);
      setAtRiskOrders(dashRes?.at_risk_orders || []);
      setReworkRisks(dashRes?.rework_risks || []);
      setStockRisks(dashRes?.stock_risks || []);
      setAlerts(alertRes || []);
    } catch {
      message.error('数据加载失败');
    } finally {
      setLoading(false);
    }
  };

  const handleScan = async () => {
    setScanning(true);
    try {
      await riskApi.scan();
      message.success('风险扫描完成');
      await fetchData();
    } catch {
      message.error('风险扫描失败');
    } finally {
      setScanning(false);
    }
  };

  const handleResolve = async (id) => {
    try {
      await riskApi.resolveAlert(id);
      message.success('已标记为已处理');
      await fetchData();
    } catch {
      message.error('处理失败');
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const orderColumns = [
    { title: '订单号', dataIndex: 'order_id', key: 'order_id' },
    { title: '客户', dataIndex: 'customer', key: 'customer' },
    { title: '款式', dataIndex: 'style', key: 'style' },
    { title: '交期', dataIndex: 'delivery_date', key: 'delivery_date' },
    { title: '优先级', dataIndex: 'priority', key: 'priority' },
    { title: '剩余天数', dataIndex: 'days_left', key: 'days_left' },
    { title: '剩余工时', dataIndex: 'remaining_hours', key: 'remaining_hours' },
    { title: '可用工时', dataIndex: 'working_hours_left', key: 'working_hours_left' },
    {
      title: '进度',
      dataIndex: 'progress',
      key: 'progress',
      render: (val) => <Progress percent={val ?? 0} size="small" />,
    },
    { title: '返工次数', dataIndex: 'rework_count', key: 'rework_count' },
    {
      title: '风险等级',
      dataIndex: 'risk_level',
      key: 'risk_level',
      render: (val) => {
        const colorMap = { safe: 'green', warning: 'orange', danger: 'red' };
        const labelMap = { safe: '安全', warning: '警告', danger: '危险' };
        return <Badge color={colorMap[val] || 'default'} text={labelMap[val] || val} />;
      },
    },
  ];

  const reworkColumns = [
    { title: '订单号', dataIndex: 'order_id', key: 'order_id' },
    { title: '客户', dataIndex: 'customer', key: 'customer' },
    { title: '款式', dataIndex: 'style', key: 'style' },
    { title: '返工次数', dataIndex: 'rework_count', key: 'rework_count' },
    {
      title: '风险等级',
      dataIndex: 'risk_level',
      key: 'risk_level',
      render: (val) => {
        const colorMap = { safe: 'green', warning: 'orange', danger: 'red' };
        const labelMap = { safe: '安全', warning: '警告', danger: '危险' };
        return <Badge color={colorMap[val] || 'default'} text={labelMap[val] || val} />;
      },
    },
  ];

  const stockColumns = [
    { title: '物料名称', dataIndex: 'name', key: 'name' },
    { title: '分类', dataIndex: 'category', key: 'category' },
    { title: '当前库存', dataIndex: 'quantity', key: 'quantity' },
    { title: '最低库存', dataIndex: 'min_quantity', key: 'min_quantity' },
    { title: '缺口', dataIndex: 'shortage', key: 'shortage' },
  ];

  const alertColumns = [
    { title: 'ID', dataIndex: 'id', key: 'id' },
    { title: '订单号', dataIndex: 'order_id', key: 'order_id' },
    {
      title: '预警类型',
      dataIndex: 'alert_type',
      key: 'alert_type',
      render: (val) => {
        const typeMap = {
          delay: { color: 'red', label: '进度落后' },
          deadline: { color: 'orange', label: '交期临近' },
          urgent: { color: 'volcano', label: '加急提醒' },
          rework: { color: 'purple', label: '返工' },
          rework_risk: { color: 'magenta', label: '返工风险' },
          stock: { color: 'gold', label: '缺料' },
        };
        const cfg = typeMap[val] || { color: 'default', label: val };
        return <Tag color={cfg.color}>{cfg.label}</Tag>;
      },
    },
    {
      title: '级别',
      dataIndex: 'level',
      key: 'level',
      render: (val) => {
        const colorMap = { danger: 'red', warning: 'orange', info: 'blue' };
        const labelMap = { danger: '严重', warning: '警告', info: '提示' };
        return <Tag color={colorMap[val] || 'default'}>{labelMap[val] || val}</Tag>;
      },
    },
    { title: '信息', dataIndex: 'message', key: 'message' },
    {
      title: '已处理',
      dataIndex: 'is_resolved',
      key: 'is_resolved',
      render: (val) => val ? <Tag color="green">是</Tag> : <Tag color="red">否</Tag>,
    },
    { title: '时间', dataIndex: 'created_at', key: 'created_at' },
    {
      title: '操作',
      key: 'actions',
      render: (_, record) =>
        !record.is_resolved && (
          <Button type="link" size="small" onClick={() => handleResolve(record.id)}>
            处理
          </Button>
        ),
    },
  ];

  const tabItems = [
    {
      key: 'delivery',
      label: '交期风险',
      children: (
        <Row gutter={16}>
          <Col span={12}>
            <Card title="严重落后" size="small">
              <Table
                dataSource={behindOrders}
                columns={orderColumns}
                rowKey="order_id"
                size="small"
                pagination={false}
              />
            </Card>
          </Col>
          <Col span={12}>
            <Card title="预警关注" size="small">
              <Table
                dataSource={atRiskOrders}
                columns={orderColumns}
                rowKey="order_id"
                size="small"
                pagination={false}
              />
            </Card>
          </Col>
        </Row>
      ),
    },
    {
      key: 'rework',
      label: '返工风险',
      children: (
        <Card size="small">
          <Table
            dataSource={reworkRisks}
            columns={reworkColumns}
            rowKey="order_id"
            size="small"
            pagination={false}
          />
        </Card>
      ),
    },
    {
      key: 'stock',
      label: '缺料风险',
      children: (
        <Card size="small">
          <Table
            dataSource={stockRisks}
            columns={stockColumns}
            rowKey="name"
            size="small"
            pagination={false}
          />
        </Card>
      ),
    },
  ];

  return (
    <div style={{ padding: 24 }}>
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="危险订单"
              value={dashboard.danger_count ?? 0}
              valueStyle={{ color: '#cf1322' }}
              prefix={<WarningOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="预警订单"
              value={dashboard.warning_count ?? 0}
              valueStyle={{ color: '#fa8c16' }}
              prefix={<ExclamationCircleOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="返工风险"
              value={dashboard.rework_count ?? 0}
              valueStyle={{ color: '#fa541c' }}
              prefix={<ExclamationCircleOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="缺料风险"
              value={dashboard.low_stock_count ?? 0}
              valueStyle={{ color: '#d48806' }}
              prefix={<ExclamationCircleOutlined />}
            />
          </Card>
        </Col>
      </Row>

      <Space style={{ marginBottom: 16 }}>
        <Button type="primary" icon={<ReloadOutlined />} loading={scanning} onClick={handleScan}>
          扫描风险
        </Button>
      </Space>

      <Tabs items={tabItems} loading={loading} />

      <Card title="预警记录" style={{ marginTop: 24 }} size="small">
        <Table
          dataSource={alerts}
          columns={alertColumns}
          rowKey="id"
          size="small"
          pagination={{ pageSize: 10 }}
        />
      </Card>
    </div>
  );
};

export default Risks;
