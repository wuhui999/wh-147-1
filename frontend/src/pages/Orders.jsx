import React, { useState, useEffect } from 'react'
import {
  Table,
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  DatePicker,
  Select,
  Tag,
  Space,
  message,
  Popconfirm,
  Descriptions,
  Badge,
  Progress,
  Statistic,
  Row,
  Col,
  Card,
} from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined, WarningOutlined } from '@ant-design/icons'
import { orderApi } from '../api'
import dayjs from 'dayjs'

const priorityConfig = {
  urgent: { color: 'red', label: '紧急' },
  high: { color: 'orange', label: '高' },
  normal: { color: 'blue', label: '普通' },
  low: { color: 'green', label: '低' },
}

const statusConfig = {
  pending: { color: 'default', label: '待处理' },
  in_progress: { color: 'processing', label: '进行中' },
  completed: { color: 'success', label: '已完成' },
}

const riskLevelConfig = {
  safe: { color: 'green', label: '安全', badge: 'success' },
  warning: { color: 'orange', label: '警告', badge: 'warning' },
  danger: { color: 'red', label: '危险', badge: 'error' },
}

export default function Orders() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editRecord, setEditRecord] = useState(null)
  const [riskModalOpen, setRiskModalOpen] = useState(false)
  const [riskData, setRiskData] = useState(null)
  const [riskLoading, setRiskLoading] = useState(false)
  const [form] = Form.useForm()

  const fetchOrders = async () => {
    setLoading(true)
    try {
      const data = await orderApi.list()
      setOrders(Array.isArray(data) ? data : [])
    } catch (e) {
      message.error(e.message || '获取订单列表失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchOrders()
  }, [])

  const handleAdd = () => {
    setEditRecord(null)
    form.resetFields()
    setModalOpen(true)
  }

  const handleEdit = (record) => {
    setEditRecord(record)
    form.setFieldsValue({
      ...record,
      delivery_date: record.delivery_date ? dayjs(record.delivery_date) : null,
    })
    setModalOpen(true)
  }

  const handleDelete = async (id) => {
    try {
      await orderApi.delete(id)
      message.success('删除成功')
      fetchOrders()
    } catch (e) {
      message.error(e.message || '删除失败')
    }
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      const payload = {
        ...values,
        delivery_date: values.delivery_date ? values.delivery_date.format('YYYY-MM-DD') : null,
      }
      if (editRecord) {
        await orderApi.update(editRecord.id, payload)
        message.success('更新成功')
      } else {
        await orderApi.create(payload)
        message.success('创建成功')
      }
      setModalOpen(false)
      form.resetFields()
      fetchOrders()
    } catch (e) {
      if (e.message) {
        message.error(e.message)
      }
    }
  }

  const handleViewRisk = async (record) => {
    setRiskLoading(true)
    setRiskModalOpen(true)
    setRiskData(null)
    try {
      const data = await orderApi.getRisk(record.id)
      setRiskData(data)
    } catch (e) {
      message.error(e.message || '获取风险信息失败')
    } finally {
      setRiskLoading(false)
    }
  }

  const columns = [
    {
      title: 'ID',
      dataIndex: 'id',
      width: 70,
    },
    {
      title: '客户',
      dataIndex: 'customer',
    },
    {
      title: '款式',
      dataIndex: 'style',
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      width: 90,
    },
    {
      title: '交货日期',
      dataIndex: 'delivery_date',
      width: 120,
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      width: 90,
      render: (val) => {
        const cfg = priorityConfig[val] || { color: 'default', label: val }
        return <Tag color={cfg.color}>{cfg.label}</Tag>
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (val) => {
        const cfg = statusConfig[val] || { color: 'default', label: val }
        return <Tag color={cfg.color}>{cfg.label}</Tag>
      },
    },
    {
      title: '返工次数',
      dataIndex: 'rework_count',
      width: 90,
      render: (val) => (val > 0 ? <Tag color="volcano">{val}</Tag> : <span>0</span>),
    },
    {
      title: '操作',
      width: 220,
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => handleEdit(record)}>
            编辑
          </Button>
          <Popconfirm title="确认删除该订单？" onConfirm={() => handleDelete(record.id)} okText="确认" cancelText="取消">
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
          <Button type="link" size="small" icon={<WarningOutlined />} onClick={() => handleViewRisk(record)}>
            查看风险
          </Button>
        </Space>
      ),
    },
  ]

  const pendingCount = orders.filter((o) => o.status === 'pending').length
  const inProgressCount = orders.filter((o) => o.status === 'in_progress').length
  const completedCount = orders.filter((o) => o.status === 'completed').length
  const urgentCount = orders.filter((o) => o.priority === 'urgent').length

  return (
    <div>
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card size="small">
            <Statistic title="待处理" value={pendingCount} valueStyle={{ color: '#8c8c8c' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="进行中" value={inProgressCount} valueStyle={{ color: '#1890ff' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="已完成" value={completedCount} valueStyle={{ color: '#52c41a' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="紧急订单" value={urgentCount} valueStyle={{ color: '#cf1322' }} />
          </Card>
        </Col>
      </Row>

      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
          新建订单
        </Button>
      </div>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={orders}
        loading={loading}
        pagination={{ pageSize: 10, showTotal: (total) => `共 ${total} 条` }}
        bordered
        size="middle"
      />

      <Modal
        title={editRecord ? '编辑订单' : '新建订单'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => {
          setModalOpen(false)
          form.resetFields()
        }}
        okText="确认"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="customer" label="客户" rules={[{ required: true, message: '请输入客户名称' }]}>
            <Input placeholder="请输入客户名称" />
          </Form.Item>
          <Form.Item name="style" label="款式" rules={[{ required: true, message: '请输入款式' }]}>
            <Input placeholder="请输入款式" />
          </Form.Item>
          <Form.Item name="quantity" label="数量" rules={[{ required: true, message: '请输入数量' }]}>
            <InputNumber min={1} style={{ width: '100%' }} placeholder="请输入数量" />
          </Form.Item>
          <Form.Item name="delivery_date" label="交货日期" rules={[{ required: true, message: '请选择交货日期' }]}>
            <DatePicker style={{ width: '100%' }} placeholder="请选择交货日期" />
          </Form.Item>
          <Form.Item name="priority" label="优先级" rules={[{ required: true, message: '请选择优先级' }]}>
            <Select placeholder="请选择优先级">
              <Select.Option value="urgent">紧急</Select.Option>
              <Select.Option value="high">高</Select.Option>
              <Select.Option value="normal">普通</Select.Option>
              <Select.Option value="low">低</Select.Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="订单风险信息"
        open={riskModalOpen}
        onCancel={() => {
          setRiskModalOpen(false)
          setRiskData(null)
        }}
        footer={null}
        width={560}
        destroyOnClose
      >
        {riskLoading ? (
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <Progress type="circle" percent={100} size={40} />
            <p style={{ marginTop: 12, color: '#999' }}>加载中...</p>
          </div>
        ) : riskData ? (
          <div>
            <Descriptions bordered column={1} size="small">
              <Descriptions.Item label="风险等级">
                <Badge
                  status={riskLevelConfig[riskData.risk_level]?.badge || 'default'}
                  text={
                    <span style={{ color: riskLevelConfig[riskData.risk_level]?.color }}>
                      {riskLevelConfig[riskData.risk_level]?.label || riskData.risk_level}
                    </span>
                  }
                />
              </Descriptions.Item>
              <Descriptions.Item label="剩余工时">
                <Statistic
                  value={riskData.remaining_hours ?? 0}
                  suffix="小时"
                  valueStyle={{ fontSize: 16, color: riskData.remaining_hours < 8 ? '#cf1322' : '#3f8600' }}
                />
              </Descriptions.Item>
              <Descriptions.Item label="距交货天数">
                <Statistic
                  value={riskData.days_until_delivery ?? 0}
                  suffix="天"
                  valueStyle={{
                    fontSize: 16,
                    color: riskData.days_until_delivery <= 2 ? '#cf1322' : riskData.days_until_delivery <= 5 ? '#fa8c16' : '#3f8600',
                  }}
                />
              </Descriptions.Item>
            </Descriptions>
            {riskData.risk_reasons && riskData.risk_reasons.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <h4 style={{ marginBottom: 8 }}>风险原因：</h4>
                <ul style={{ paddingLeft: 20, margin: 0 }}>
                  {riskData.risk_reasons.map((reason, idx) => (
                    <li key={idx} style={{ marginBottom: 4, color: '#595959' }}>
                      {reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '40px 0', color: '#999' }}>暂无风险数据</div>
        )}
      </Modal>
    </div>
  )
}
