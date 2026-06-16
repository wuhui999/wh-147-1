import React, { useState, useEffect } from 'react'
import {
  Table,
  Button,
  Modal,
  Form,
  InputNumber,
  Select,
  Tag,
  Space,
  message,
  Popconfirm,
  Checkbox,
  Descriptions,
  Divider,
  Row,
  Col,
  Alert,
} from 'antd'
import { processApi, orderApi, workerApi, inventoryApi } from '../api'

const processTypeConfig = {
  破篾: { color: 'brown', label: '破篾' },
  染色: { color: 'purple', label: '染色' },
  编织: { color: 'green', label: '编织' },
  质检: { color: 'blue', label: '质检' },
}

const statusConfig = {
  pending: { color: 'default', label: '待处理' },
  in_progress: { color: 'processing', label: '进行中' },
  completed: { color: 'success', label: '已完成' },
}

const categoryColorMap = {
  竹材: 'brown',
  染料: 'purple',
  半成品: 'green',
}

export default function Processes() {
  const [processes, setProcesses] = useState([])
  const [orders, setOrders] = useState([])
  const [filterOrderId, setFilterOrderId] = useState(undefined)
  const [loading, setLoading] = useState(false)
  const [startModalOpen, setStartModalOpen] = useState(false)
  const [completeModalOpen, setCompleteModalOpen] = useState(false)
  const [currentRecord, setCurrentRecord] = useState(null)
  const [workers, setWorkers] = useState([])
  const [workersLoading, setWorkersLoading] = useState(false)
  const [startForm] = Form.useForm()
  const [completeForm] = Form.useForm()
  const [processMaterials, setProcessMaterials] = useState([])
  const [materialsLoading, setMaterialsLoading] = useState(false)
  const [inventoryList, setInventoryList] = useState([])

  const fetchProcesses = async (orderId) => {
    setLoading(true)
    try {
      const data = await processApi.list(orderId)
      setProcesses(Array.isArray(data) ? data : [])
    } catch (e) {
      message.error(e.message || '获取工序列表失败')
    } finally {
      setLoading(false)
    }
  }

  const fetchOrders = async () => {
    try {
      const data = await orderApi.list()
      setOrders(Array.isArray(data) ? data : [])
    } catch (e) {
      message.error(e.message || '获取订单列表失败')
    }
  }

  const fetchInventory = async () => {
    try {
      const data = await inventoryApi.list()
      setInventoryList(Array.isArray(data) ? data : [])
    } catch (e) {
      message.error(e.message || '获取库存列表失败')
    }
  }

  useEffect(() => {
    fetchOrders()
    fetchInventory()
  }, [])

  useEffect(() => {
    fetchProcesses(filterOrderId)
  }, [filterOrderId])

  const loadProcessMaterials = async (processId) => {
    setMaterialsLoading(true)
    try {
      const data = await processApi.getMaterials(processId)
      const materials = Array.isArray(data) ? data : []
      setProcessMaterials(
        materials.map((m) => ({
          ...m,
          key: m.id || `${m.inventory_id}`,
          deduct_quantity: m.total_quantity,
        }))
      )
    } catch (e) {
      message.error(e.message || '获取工序原材料失败')
    } finally {
      setMaterialsLoading(false)
    }
  }

  const handleStart = (record) => {
    setCurrentRecord(record)
    startForm.resetFields()
    setStartModalOpen(true)
    setProcessMaterials([])
    loadProcessMaterials(record.process.id)
    setWorkersLoading(true)
    workerApi
      .available(record.process.process_type)
      .then((data) => {
        setWorkers(Array.isArray(data) ? data : [])
      })
      .catch((e) => {
        message.error(e.message || '获取可用师傅失败')
      })
      .finally(() => {
        setWorkersLoading(false)
      })
  }

  const handleStartSubmit = async () => {
    try {
      const values = await startForm.validateFields()
      const materials = processMaterials
        .filter((m) => m.deduct_quantity > 0)
        .map((m) => ({
          inventory_id: m.inventory_id,
          quantity: m.deduct_quantity,
        }))

      await processApi.start(currentRecord.process.id, {
        worker_id: values.worker_id,
        materials,
      })
      message.success('开工成功')
      setStartModalOpen(false)
      fetchProcesses(filterOrderId)
    } catch (e) {
      if (e.message) {
        message.error(e.message)
      }
    }
  }

  const handleComplete = (record) => {
    setCurrentRecord(record)
    completeForm.resetFields()
    setCompleteModalOpen(true)
  }

  const handleCompleteSubmit = async () => {
    try {
      const values = await completeForm.validateFields()
      await processApi.complete(currentRecord.process.id, {
        actual_hours: values.actual_hours || 0,
        is_rework: values.is_rework || false,
      })
      message.success('完工成功')
      setCompleteModalOpen(false)
      fetchProcesses(filterOrderId)
    } catch (e) {
      if (e.message) {
        message.error(e.message)
      }
    }
  }

  const handleRework = async (record) => {
    try {
      await processApi.rework(record.process.id, {})
      message.success('已标记返工，后续工序已重置')
      fetchProcesses(filterOrderId)
    } catch (e) {
      message.error(e.message || '返工操作失败')
    }
  }

  const handleMaterialQtyChange = (inventoryId, value) => {
    setProcessMaterials((prev) =>
      prev.map((m) =>
        m.inventory_id === inventoryId
          ? {
              ...m,
              deduct_quantity: value,
              is_enough: m.stock_quantity >= value,
            }
          : m
      )
    )
  }

  const handleMaterialChange = (index, inventoryId) => {
    const inv = inventoryList.find((i) => i.id === inventoryId)
    if (!inv) return

    setProcessMaterials((prev) => {
      const newMaterials = [...prev]
      const original = newMaterials[index]
      newMaterials[index] = {
        ...original,
        inventory_id: inv.id,
        inventory_name: inv.name,
        category: inv.category,
        unit: inv.unit,
        stock_quantity: inv.quantity,
        deduct_quantity: original.deduct_quantity || 0,
        is_enough: inv.quantity >= (original.deduct_quantity || 0),
      }
      return newMaterials
    })
  }

  const getInventoryByCategory = (category) => {
    return inventoryList.filter((i) => i.category === category)
  }

  const columns = [
    {
      title: 'ID',
      dataIndex: ['process', 'id'],
      width: 70,
    },
    {
      title: '订单信息',
      width: 180,
      render: (_, record) => (
        <span>
          {record.order_customer} / {record.order_style}
        </span>
      ),
    },
    {
      title: '工序类型',
      dataIndex: ['process', 'process_type'],
      width: 100,
      render: (val) => {
        const cfg = processTypeConfig[val] || { color: 'default', label: val }
        return <Tag color={cfg.color}>{cfg.label}</Tag>
      },
    },
    {
      title: '顺序',
      dataIndex: ['process', 'sequence'],
      width: 70,
    },
    {
      title: '状态',
      dataIndex: ['process', 'status'],
      width: 100,
      render: (val) => {
        const cfg = statusConfig[val] || { color: 'default', label: val }
        return <Tag color={cfg.color}>{cfg.label}</Tag>
      },
    },
    {
      title: '师傅',
      dataIndex: 'worker_name',
      width: 100,
      render: (val) => val || '-',
    },
    {
      title: '开工时间',
      dataIndex: ['process', 'started_at'],
      width: 160,
      render: (val) => val || '-',
    },
    {
      title: '完工时间',
      dataIndex: ['process', 'completed_at'],
      width: 160,
      render: (val) => val || '-',
    },
    {
      title: '预计工时',
      dataIndex: ['process', 'estimated_hours'],
      width: 90,
      render: (val) => (val != null ? `${val}h` : '-'),
    },
    {
      title: '实际工时',
      dataIndex: ['process', 'actual_hours'],
      width: 90,
      render: (val) => (val > 0 ? `${val}h` : '-'),
    },
    {
      title: '返工次数',
      dataIndex: ['process', 'rework_count'],
      width: 90,
      render: (val) => (val > 0 ? <Tag color="volcano">{val}</Tag> : <span>0</span>),
    },
    {
      title: '操作',
      width: 120,
      fixed: 'right',
      render: (_, record) => {
        const status = record.process.status
        if (status === 'pending') {
          return (
            <Button type="primary" size="small" onClick={() => handleStart(record)}>
              开工
            </Button>
          )
        }
        if (status === 'in_progress') {
          return (
            <Button type="primary" size="small" onClick={() => handleComplete(record)}>
              完工
            </Button>
          )
        }
        if (status === 'completed') {
          return (
            <Popconfirm
              title="确认对该工序进行返工？后续工序将被重置"
              onConfirm={() => handleRework(record)}
              okText="确认"
              cancelText="取消"
            >
              <Button size="small" danger>
                返工
              </Button>
            </Popconfirm>
          )
        }
        return null
      },
    },
  ]

  const hasInsufficientStock = processMaterials.some((m) => !m.is_enough && m.deduct_quantity > 0)

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center' }}>
        <span style={{ marginRight: 8 }}>按订单筛选：</span>
        <Select
          allowClear
          placeholder="全部订单"
          style={{ width: 280 }}
          value={filterOrderId}
          onChange={(val) => setFilterOrderId(val)}
          loading={orders.length === 0}
        >
          {orders.map((o) => (
            <Select.Option key={o.id} value={o.id}>
              {o.id} - {o.customer} / {o.style}
            </Select.Option>
          ))}
        </Select>
      </div>

      <Table
        rowKey={(r) => r.process.id}
        columns={columns}
        dataSource={processes}
        loading={loading}
        pagination={{ pageSize: 10, showTotal: (total) => `共 ${total} 条` }}
        bordered
        size="middle"
        scroll={{ x: 1300 }}
      />

      <Modal
        title="开工 - 选择师傅与原材料"
        open={startModalOpen}
        onOk={handleStartSubmit}
        onCancel={() => setStartModalOpen(false)}
        okText="确认开工"
        cancelText="取消"
        destroyOnClose
        width={600}
        okButtonProps={{ disabled: hasInsufficientStock }}
      >
        {currentRecord && (
          <Descriptions bordered column={1} size="small" style={{ marginBottom: 16 }}>
            <Descriptions.Item label="工序类型">
              <Tag color={processTypeConfig[currentRecord.process.process_type]?.color}>
                {currentRecord.process.process_type}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="订单">
              {currentRecord.order_customer} / {currentRecord.order_style}
            </Descriptions.Item>
            <Descriptions.Item label="订单数量">{currentRecord.order_quantity || '-'}</Descriptions.Item>
          </Descriptions>
        )}

        <Form form={startForm} layout="vertical">
          <Form.Item
            name="worker_id"
            label="选择师傅"
            rules={[{ required: true, message: '请选择师傅' }]}
          >
            <Select placeholder="请选择师傅" loading={workersLoading}>
              {workers.map((w) => (
                <Select.Option key={w.id} value={w.id}>
                  {w.name}（{w.skills}）
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
        </Form>

        <Divider orientation="left">原材料扣减</Divider>

        {materialsLoading ? (
          <div style={{ textAlign: 'center', padding: '20px 0', color: '#999' }}>加载中...</div>
        ) : processMaterials.length > 0 ? (
          <div>
            {processMaterials.map((m, index) => (
              <div
                key={m.key || m.inventory_id}
                style={{
                  padding: 12,
                  marginBottom: 8,
                  background: m.is_enough ? '#f6ffed' : '#fff2f0',
                  borderRadius: 4,
                  border: `1px solid ${m.is_enough ? '#b7eb8f' : '#ffccc7'}`,
                }}
              >
                <Row gutter={12} align="middle">
                  <Col span={10}>
                    <div style={{ marginBottom: 4 }}>
                      <Tag color={categoryColorMap[m.category]}>{m.category}</Tag>
                    </div>
                    <Select
                      style={{ width: '100%' }}
                      value={m.inventory_id}
                      onChange={(val) => handleMaterialChange(index, val)}
                    >
                      {getInventoryByCategory(m.category).map((inv) => (
                        <Select.Option key={inv.id} value={inv.id}>
                          {inv.name}（库存: {inv.quantity} {inv.unit}）
                        </Select.Option>
                      ))}
                    </Select>
                  </Col>
                  <Col span={6}>
                    <div style={{ color: '#8c8c8c', fontSize: 12, marginBottom: 4 }}>扣减数量</div>
                    <InputNumber
                      min={0}
                      step={0.1}
                      value={m.deduct_quantity}
                      onChange={(val) => handleMaterialQtyChange(m.inventory_id, val)}
                      style={{ width: '100%' }}
                      addonAfter={m.unit}
                    />
                  </Col>
                  <Col span={4}>
                    <div style={{ color: '#8c8c8c', fontSize: 12, marginBottom: 4 }}>当前库存</div>
                    <div style={{ fontSize: 14, fontWeight: 500, color: m.is_enough ? '#52c41a' : '#cf1322' }}>
                      {m.stock_quantity} {m.unit}
                    </div>
                  </Col>
                  <Col span={4}>
                    <div style={{ color: '#8c8c8c', fontSize: 12, marginBottom: 4 }}>状态</div>
                    <Tag color={m.is_enough ? 'green' : 'red'}>
                      {m.is_enough ? '充足' : '不足'}
                    </Tag>
                  </Col>
                </Row>
              </div>
            ))}

            {hasInsufficientStock && (
              <Alert
                type="warning"
                showIcon
                message="部分物料库存不足，无法开工"
                style={{ marginTop: 12 }}
              />
            )}
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '20px 0', color: '#999' }}>
            该工序无需扣减原材料
          </div>
        )}
      </Modal>

      <Modal
        title="完工 - 填写工时"
        open={completeModalOpen}
        onOk={handleCompleteSubmit}
        onCancel={() => setCompleteModalOpen(false)}
        okText="确认完工"
        cancelText="取消"
        destroyOnClose
      >
        {currentRecord && (
          <Descriptions bordered column={1} size="small" style={{ marginBottom: 16 }}>
            <Descriptions.Item label="工序类型">
              <Tag color={processTypeConfig[currentRecord.process.process_type]?.color}>
                {currentRecord.process.process_type}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="师傅">{currentRecord.worker_name || '-'}</Descriptions.Item>
            <Descriptions.Item label="预计工时">
              {currentRecord.process.estimated_hours}h
            </Descriptions.Item>
          </Descriptions>
        )}
        <Form form={completeForm} layout="vertical">
          <Form.Item
            name="actual_hours"
            label="实际工时"
            rules={[{ required: true, message: '请输入实际工时' }]}
          >
            <InputNumber min={0.1} step={0.5} style={{ width: '100%' }} placeholder="请输入实际工时" />
          </Form.Item>
          <Form.Item name="is_rework" valuePropName="checked">
            <Checkbox>是否为返工</Checkbox>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
