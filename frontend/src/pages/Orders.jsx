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
  Divider,
  Collapse,
  Tooltip,
} from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined, WarningOutlined, ShopOutlined } from '@ant-design/icons'
import { orderApi, inventoryApi } from '../api'
import dayjs from 'dayjs'

const { Panel } = Collapse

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

const processTypeConfig = {
  破篾: { color: 'brown', label: '破篾' },
  染色: { color: 'purple', label: '染色' },
  编织: { color: 'green', label: '编织' },
  质检: { color: 'blue', label: '质检' },
}

const categoryColorMap = {
  竹材: 'brown',
  染料: 'purple',
  半成品: 'green',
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
  const [recommendMaterials, setRecommendMaterials] = useState([])
  const [selectedMaterials, setSelectedMaterials] = useState([])
  const [recommendLoading, setRecommendLoading] = useState(false)
  const [inventoryList, setInventoryList] = useState([])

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

  const loadRecommendMaterials = async (quantity, style) => {
    if (!quantity || quantity <= 0) return
    setRecommendLoading(true)
    try {
      const data = await orderApi.recommendMaterials(quantity, style)
      setRecommendMaterials(Array.isArray(data) ? data : [])
      const defaultSelected = []
      const added = new Set()
      for (const m of data) {
        if (!added.has(m.process_type) && m.is_enough) {
          defaultSelected.push({
            ...m,
            key: `${m.process_type}-${m.inventory_id}`,
          })
          added.add(m.process_type)
        }
      }
      if (!editRecord) {
        setSelectedMaterials(defaultSelected)
      }
    } catch (e) {
      message.error(e.message || '获取推荐原材料失败')
    } finally {
      setRecommendLoading(false)
    }
  }

  const handleQuantityChange = (value) => {
    const styleVal = form.getFieldValue('style')
    loadRecommendMaterials(value, styleVal)
    setSelectedMaterials((prev) =>
      prev.map((m) => ({
        ...m,
        total_quantity: Number((m.unit_quantity * value).toFixed(2)),
      }))
    )
  }

  const handleStyleChange = (value) => {
    const qty = form.getFieldValue('quantity')
    if (qty) {
      loadRecommendMaterials(qty, value)
    }
  }

  const handleAdd = () => {
    setEditRecord(null)
    form.resetFields()
    form.setFieldsValue({ quantity: 10, priority: 'normal' })
    setSelectedMaterials([])
    setRecommendMaterials([])
    loadRecommendMaterials(10, '')
    setModalOpen(true)
  }

  const handleEdit = (record) => {
    setEditRecord(record)
    form.setFieldsValue({
      ...record,
      delivery_date: record.delivery_date ? dayjs(record.delivery_date) : null,
    })
    setSelectedMaterials([])
    setRecommendMaterials([])
    loadRecommendMaterials(record.quantity, record.style)
    orderApi
      .getMaterials(record.id)
      .then((data) => {
        const materials = Array.isArray(data) ? data : []
        setSelectedMaterials(
          materials.map((m) => ({
            ...m,
            key: `${m.process_type}-${m.inventory_id}`,
            inventory_name: m.inventory_name,
            category: m.inventory_category,
            unit: m.inventory_unit,
          }))
        )
      })
      .catch((e) => {
        message.error(e.message || '获取订单原材料失败')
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

  const handleMaterialSelect = (processType, inventoryId) => {
    const inv = inventoryList.find((i) => i.id === inventoryId)
    if (!inv) return

    setSelectedMaterials((prev) => {
      const filtered = prev.filter((m) => m.process_type !== processType)
      const rec = recommendMaterials.find(
        (m) => m.process_type === processType && m.inventory_id === inventoryId
      )
      const unitQty = rec ? rec.unit_quantity : 0.1
      const qty = form.getFieldValue('quantity') || 10
      return [
        ...filtered,
        {
          key: `${processType}-${inventoryId}`,
          process_type: processType,
          inventory_id: inventoryId,
          inventory_name: inv.name,
          category: inv.category,
          unit: inv.unit,
          unit_quantity: unitQty,
          total_quantity: Number((unitQty * qty).toFixed(2)),
          stock_quantity: inv.quantity,
          is_enough: inv.quantity >= unitQty * qty,
        },
      ]
    })
  }

  const handleUnitQtyChange = (processType, value) => {
    const qty = form.getFieldValue('quantity') || 10
    setSelectedMaterials((prev) =>
      prev.map((m) =>
        m.process_type === processType
          ? {
              ...m,
              unit_quantity: value,
              total_quantity: Number((value * qty).toFixed(2)),
              is_enough: m.stock_quantity >= value * qty,
            }
          : m
      )
    )
  }

  const handleRemoveMaterial = (processType) => {
    setSelectedMaterials((prev) => prev.filter((m) => m.process_type !== processType))
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      const materials = selectedMaterials.map((m) => ({
        inventory_id: m.inventory_id,
        process_type: m.process_type,
        unit_quantity: m.unit_quantity,
      }))
      const payload = {
        ...values,
        delivery_date: values.delivery_date ? values.delivery_date.format('YYYY-MM-DD') : null,
        materials,
      }
      if (editRecord) {
        await orderApi.update(editRecord.id, payload)
        await orderApi.updateMaterials(editRecord.id, materials)
        message.success('更新成功')
      } else {
        await orderApi.create(payload)
        message.success('创建成功')
      }
      setModalOpen(false)
      form.resetFields()
      setSelectedMaterials([])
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

  const getInventoryByCategory = (category) => {
    return inventoryList.filter((i) => i.category === category)
  }

  const getCategoryByProcessType = (processType) => {
    const map = {
      破篾: '竹材',
      染色: '染料',
      编织: '半成品',
      质检: '',
    }
    return map[processType] || ''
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
      width: 260,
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

  const processTypes = ['破篾', '染色', '编织', '质检']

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
          setSelectedMaterials([])
        }}
        okText="确认"
        cancelText="取消"
        destroyOnClose
        width={680}
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="customer" label="客户" rules={[{ required: true, message: '请输入客户名称' }]}>
                <Input placeholder="请输入客户名称" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="style" label="款式" rules={[{ required: true, message: '请输入款式' }]}>
                <Input placeholder="请输入款式" onChange={(e) => handleStyleChange(e.target.value)} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="quantity" label="数量" rules={[{ required: true, message: '请输入数量' }]}>
                <InputNumber
                  min={1}
                  style={{ width: '100%' }}
                  placeholder="请输入数量"
                  onChange={handleQuantityChange}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="delivery_date" label="交货日期" rules={[{ required: true, message: '请选择交货日期' }]}>
                <DatePicker style={{ width: '100%' }} placeholder="请选择交货日期" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="priority" label="优先级" rules={[{ required: true, message: '请选择优先级' }]}>
            <Select placeholder="请选择优先级">
              <Select.Option value="urgent">紧急</Select.Option>
              <Select.Option value="high">高</Select.Option>
              <Select.Option value="normal">普通</Select.Option>
              <Select.Option value="low">低</Select.Option>
            </Select>
          </Form.Item>

          <Divider orientation="left">
            <ShopOutlined /> 原材料配置
          </Divider>

          <Collapse defaultActiveKey={processTypes}>
            {processTypes.map((pt) => {
              const category = getCategoryByProcessType(pt)
              const selected = selectedMaterials.find((m) => m.process_type === pt)
              const invOptions = getInventoryByCategory(category)
              return (
                <Panel
                  header={
                    <Space>
                      <Tag color={processTypeConfig[pt]?.color}>{pt}</Tag>
                      {selected ? (
                        <>
                          <span style={{ color: '#595959' }}>{selected.inventory_name}</span>
                          <Tag color={selected.is_enough ? 'green' : 'red'}>
                            {selected.total_quantity} {selected.unit}
                            {selected.is_enough ? ' · 库存充足' : ' · 库存不足'}
                          </Tag>
                        </>
                      ) : (
                        <span style={{ color: '#bfbfbf' }}>未选择</span>
                      )}
                    </Space>
                  }
                  key={pt}
                >
                  {category ? (
                    <div>
                      <div style={{ marginBottom: 12 }}>
                        <span style={{ marginRight: 8 }}>选择物料：</span>
                        <Select
                          style={{ width: 240 }}
                          placeholder="请选择原材料"
                          value={selected?.inventory_id}
                          onChange={(val) => handleMaterialSelect(pt, val)}
                          allowClear
                        >
                          {invOptions.map((inv) => (
                            <Select.Option key={inv.id} value={inv.id}>
                              {inv.name}（库存: {inv.quantity} {inv.unit}）
                            </Select.Option>
                          ))}
                        </Select>
                      </div>
                      {selected && (
                        <div>
                          <Row gutter={16} align="middle">
                            <Col span={8}>
                              <div style={{ color: '#8c8c8c', fontSize: 12 }}>单位用量（每件）</div>
                              <InputNumber
                                min={0}
                                step={0.1}
                                value={selected.unit_quantity}
                                onChange={(val) => handleUnitQtyChange(pt, val)}
                                style={{ width: '100%', marginTop: 4 }}
                                addonAfter={selected.unit}
                              />
                            </Col>
                            <Col span={8}>
                              <div style={{ color: '#8c8c8c', fontSize: 12 }}>总用量</div>
                              <div style={{ marginTop: 4, fontSize: 16, fontWeight: 500 }}>
                                {selected.total_quantity} {selected.unit}
                              </div>
                            </Col>
                            <Col span={8}>
                              <div style={{ color: '#8c8c8c', fontSize: 12 }}>当前库存</div>
                              <div
                                style={{
                                  marginTop: 4,
                                  fontSize: 16,
                                  fontWeight: 500,
                                  color: selected.is_enough ? '#52c41a' : '#cf1322',
                                }}
                              >
                                {selected.stock_quantity} {selected.unit}
                              </div>
                            </Col>
                          </Row>
                          <div style={{ marginTop: 12, textAlign: 'right' }}>
                            <Button size="small" danger type="link" onClick={() => handleRemoveMaterial(pt)}>
                              移除
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{ color: '#8c8c8c' }}>该工序无需原材料</div>
                  )}
                </Panel>
              )
            })}
          </Collapse>

          {selectedMaterials.length > 0 && (
            <div style={{ marginTop: 16, padding: 12, background: '#f6ffed', borderRadius: 4 }}>
              <div style={{ marginBottom: 8, fontWeight: 500 }}>已选原材料清单：</div>
              {selectedMaterials.map((m) => (
                <div key={m.key} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                  <span>
                    <Tag color={processTypeConfig[m.process_type]?.color}>{m.process_type}</Tag>
                    <Tag color={categoryColorMap[m.category]}>{m.inventory_name}</Tag>
                  </span>
                  <span style={{ color: m.is_enough ? '#52c41a' : '#cf1322' }}>
                    {m.total_quantity} {m.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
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
