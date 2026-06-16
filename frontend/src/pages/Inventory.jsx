import React, { useState, useEffect } from 'react'
import {
  Table,
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  Tag,
  Space,
  message,
  Popconfirm,
  Alert,
  Row,
  Col,
  Badge,
} from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined, ShoppingCartOutlined } from '@ant-design/icons'
import { inventoryApi } from '../api'

const categoryColorMap = {
  '竹材': 'brown',
  '染料': 'purple',
  '半成品': 'green',
}

const categoryOptions = ['竹材', '染料', '半成品']

const filterOptions = [
  { value: '', label: '全部' },
  { value: '竹材', label: '竹材' },
  { value: '染料', label: '染料' },
  { value: '半成品', label: '半成品' },
]

export default function Inventory() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [restockOpen, setRestockOpen] = useState(false)
  const [editRecord, setEditRecord] = useState(null)
  const [restockRecord, setRestockRecord] = useState(null)
  const [categoryFilter, setCategoryFilter] = useState(undefined)
  const [lowStockItems, setLowStockItems] = useState([])
  const [form] = Form.useForm()
  const [restockForm] = Form.useForm()

  const fetchItems = async (category) => {
    setLoading(true)
    try {
      const data = await inventoryApi.list(category)
      setItems(Array.isArray(data) ? data : [])
    } catch (e) {
      message.error(e.message || '获取库存列表失败')
    } finally {
      setLoading(false)
    }
  }

  const fetchLowStock = async () => {
    try {
      const data = await inventoryApi.lowStock()
      setLowStockItems(Array.isArray(data) ? data : [])
    } catch (e) {
      message.error(e.message || '获取低库存预警失败')
    }
  }

  useEffect(() => {
    fetchItems(categoryFilter)
    fetchLowStock()
  }, [categoryFilter])

  const handleAdd = () => {
    setEditRecord(null)
    form.resetFields()
    setModalOpen(true)
  }

  const handleEdit = (record) => {
    setEditRecord(record)
    form.setFieldsValue({
      name: record.name,
      category: record.category,
      quantity: record.quantity,
      unit: record.unit,
      min_quantity: record.min_quantity,
    })
    setModalOpen(true)
  }

  const handleDelete = async (id) => {
    try {
      await inventoryApi.delete(id)
      message.success('删除成功')
      fetchItems(categoryFilter)
      fetchLowStock()
    } catch (e) {
      message.error(e.message || '删除失败')
    }
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      if (editRecord) {
        await inventoryApi.update(editRecord.id, values)
        message.success('更新成功')
      } else {
        await inventoryApi.create(values)
        message.success('创建成功')
      }
      setModalOpen(false)
      form.resetFields()
      fetchItems(categoryFilter)
      fetchLowStock()
    } catch (e) {
      if (e.message) {
        message.error(e.message)
      }
    }
  }

  const handleRestock = (record) => {
    setRestockRecord(record)
    restockForm.resetFields()
    setRestockOpen(true)
  }

  const handleRestockSubmit = async () => {
    try {
      const values = await restockForm.validateFields()
      await inventoryApi.restock({
        inventory_id: restockRecord.id,
        quantity: values.quantity,
        order_id: 0,
      })
      message.success('补货成功')
      setRestockOpen(false)
      restockForm.resetFields()
      fetchItems(categoryFilter)
      fetchLowStock()
    } catch (e) {
      if (e.message) {
        message.error(e.message)
      }
    }
  }

  const columns = [
    {
      title: 'ID',
      dataIndex: 'id',
      width: 70,
    },
    {
      title: '名称',
      dataIndex: 'name',
    },
    {
      title: '分类',
      dataIndex: 'category',
      width: 100,
      render: (val) => (
        <Tag color={categoryColorMap[val] || 'default'}>{val}</Tag>
      ),
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      width: 100,
    },
    {
      title: '单位',
      dataIndex: 'unit',
      width: 80,
    },
    {
      title: '最低库存',
      dataIndex: 'min_quantity',
      width: 100,
    },
    {
      title: '状态',
      width: 100,
      render: (_, record) => {
        if (record.quantity <= record.min_quantity) {
          return <Tag color="warning">库存不足</Tag>
        }
        return <Tag color="success">库存充足</Tag>
      },
    },
    {
      title: '操作',
      width: 240,
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" icon={<ShoppingCartOutlined />} onClick={() => handleRestock(record)}>
            补货
          </Button>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => handleEdit(record)}>
            编辑
          </Button>
          <Popconfirm title="确认删除该库存项？" onConfirm={() => handleDelete(record.id)} okText="确认" cancelText="取消">
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div>
      {lowStockItems.length > 0 && (
        <Row gutter={[16, 12]} style={{ marginBottom: 16 }}>
          {lowStockItems.map((item) => (
            <Col key={item.id} span={24}>
              <Alert
                message={`${item.name}（${item.category}）库存不足：当前 ${item.quantity} ${item.unit}，最低库存 ${item.min_quantity} ${item.unit}`}
                type="warning"
                showIcon
                banner
              />
            </Col>
          ))}
        </Row>
      )}

      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Space>
          <Select
            placeholder="按分类筛选"
            style={{ width: 200 }}
            value={categoryFilter}
            onChange={(val) => setCategoryFilter(val)}
          >
            {filterOptions.map((opt) => (
              <Select.Option key={opt.value} value={opt.value}>{opt.label}</Select.Option>
            ))}
          </Select>
          <Badge count={lowStockItems.length} offset={[6, 0]}>
            <Button type="default" onClick={fetchLowStock}>
              低库存预警
            </Button>
          </Badge>
        </Space>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
          添加库存
        </Button>
      </div>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={items}
        loading={loading}
        pagination={{ pageSize: 10, showTotal: (total) => `共 ${total} 条` }}
        bordered
        size="middle"
      />

      <Modal
        title={editRecord ? '编辑库存' : '添加库存'}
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
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="请输入名称" />
          </Form.Item>
          <Form.Item name="category" label="分类" rules={[{ required: true, message: '请选择分类' }]}>
            <Select placeholder="请选择分类">
              {categoryOptions.map((c) => (
                <Select.Option key={c} value={c}>{c}</Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="quantity" label="数量" rules={[{ required: true, message: '请输入数量' }]}>
            <InputNumber min={0} style={{ width: '100%' }} placeholder="请输入数量" />
          </Form.Item>
          <Form.Item name="unit" label="单位" rules={[{ required: true, message: '请输入单位' }]}>
            <Input placeholder="请输入单位" />
          </Form.Item>
          <Form.Item name="min_quantity" label="最低库存" rules={[{ required: true, message: '请输入最低库存' }]}>
            <InputNumber min={0} style={{ width: '100%' }} placeholder="请输入最低库存" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`补货 - ${restockRecord?.name || ''}`}
        open={restockOpen}
        onOk={handleRestockSubmit}
        onCancel={() => {
          setRestockOpen(false)
          restockForm.resetFields()
        }}
        okText="确认"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={restockForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="quantity" label="补货数量" rules={[{ required: true, message: '请输入补货数量' }]}>
            <InputNumber min={1} style={{ width: '100%' }} placeholder="请输入补货数量" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
