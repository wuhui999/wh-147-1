import React, { useState, useEffect } from 'react'
import {
  Table,
  Button,
  Modal,
  Form,
  Input,
  Select,
  Tag,
  Space,
  message,
  Popconfirm,
  Checkbox,
} from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons'
import { workerApi } from '../api'

const skillColorMap = {
  '破篾': 'brown',
  '染色': 'purple',
  '编织': 'green',
  '质检': 'blue',
}

const skillOptions = ['破篾', '染色', '编织', '质检']

const statusConfig = {
  idle: { color: 'green', label: '空闲' },
  busy: { color: 'red', label: '忙碌' },
}

export default function Workers() {
  const [workers, setWorkers] = useState([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editRecord, setEditRecord] = useState(null)
  const [skillFilter, setSkillFilter] = useState(undefined)
  const [form] = Form.useForm()

  const fetchWorkers = async (skill) => {
    setLoading(true)
    try {
      const data = await workerApi.list(skill)
      setWorkers(Array.isArray(data) ? data : [])
    } catch (e) {
      message.error(e.message || '获取工人列表失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchWorkers(skillFilter)
  }, [skillFilter])

  const handleAdd = () => {
    setEditRecord(null)
    form.resetFields()
    setModalOpen(true)
  }

  const handleEdit = (record) => {
    setEditRecord(record)
    form.setFieldsValue({
      name: record.name,
      skills: record.skills ? record.skills.split(',') : [],
      status: record.status,
    })
    setModalOpen(true)
  }

  const handleDelete = async (id) => {
    try {
      await workerApi.delete(id)
      message.success('删除成功')
      fetchWorkers(skillFilter)
    } catch (e) {
      message.error(e.message || '删除失败')
    }
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      const payload = {
        ...values,
        skills: values.skills ? values.skills.join(',') : '',
      }
      if (editRecord) {
        await workerApi.update(editRecord.id, payload)
        message.success('更新成功')
      } else {
        await workerApi.create(payload)
        message.success('创建成功')
      }
      setModalOpen(false)
      form.resetFields()
      fetchWorkers(skillFilter)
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
      title: '姓名',
      dataIndex: 'name',
    },
    {
      title: '技能',
      dataIndex: 'skills',
      render: (val) => {
        if (!val) return null
        return val.split(',').map((skill) => (
          <Tag key={skill} color={skillColorMap[skill] || 'default'}>
            {skill}
          </Tag>
        ))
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
      title: '当前任务',
      dataIndex: 'current_task',
    },
    {
      title: '操作',
      width: 160,
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => handleEdit(record)}>
            编辑
          </Button>
          <Popconfirm title="确认删除该工人？" onConfirm={() => handleDelete(record.id)} okText="确认" cancelText="取消">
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
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Select
          allowClear
          placeholder="按技能筛选"
          style={{ width: 200 }}
          value={skillFilter}
          onChange={(val) => setSkillFilter(val)}
        >
          {skillOptions.map((s) => (
            <Select.Option key={s} value={s}>{s}</Select.Option>
          ))}
        </Select>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
          添加工人
        </Button>
      </div>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={workers}
        loading={loading}
        pagination={{ pageSize: 10, showTotal: (total) => `共 ${total} 条` }}
        bordered
        size="middle"
      />

      <Modal
        title={editRecord ? '编辑工人' : '添加工人'}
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
          <Form.Item name="name" label="姓名" rules={[{ required: true, message: '请输入姓名' }]}>
            <Input placeholder="请输入姓名" />
          </Form.Item>
          <Form.Item name="skills" label="技能" rules={[{ required: true, message: '请选择技能' }]}>
            <Checkbox.Group>
              {skillOptions.map((s) => (
                <Checkbox key={s} value={s}>{s}</Checkbox>
              ))}
            </Checkbox.Group>
          </Form.Item>
          <Form.Item name="status" label="状态" rules={[{ required: true, message: '请选择状态' }]}>
            <Select placeholder="请选择状态">
              <Select.Option value="idle">空闲</Select.Option>
              <Select.Option value="busy">忙碌</Select.Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
