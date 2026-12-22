import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import InstanceRepository from '@cornflow-ui/core/repositories/InstanceRepository'

// Mock the API client
vi.mock('@cornflow-ui/core/api/Api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    remove: vi.fn(),
  },
}))

// Mock the general store (schemaConfig is shared so tests can set a schema)
const mockSchemaConfig = vi.hoisted(() => ({
  instanceSchema: {} as any,
  instanceChecksSchema: {},
}))

vi.mock('@cornflow-ui/core/stores/general', () => ({
  useGeneralStore: () => ({
    appConfig: {
      Instance: vi.fn(),
    },
    schemaConfig: mockSchemaConfig,
    getSchemaName: 'test-schema',
  }),
}))

// Mock Instance model
vi.mock('@cornflow-ui/core/models/Instance', () => ({
  InstanceCore: vi.fn(),
}))

describe('InstanceRepository', () => {
  let repository: InstanceRepository
  let mockClient: any
  let mockGeneralStore: any

  beforeEach(async () => {
    // Get mocked modules
    const Api = await import('@cornflow-ui/core/api/Api')
    const { useGeneralStore } = await import('@cornflow-ui/core/stores/general')

    mockClient = Api.default
    mockGeneralStore = useGeneralStore()

    // Reset mocks
    vi.clearAllMocks()

    repository = new InstanceRepository()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('getInstance', () => {
    const mockInstanceData = {
      id: 'test-instance-id',
      data: {
        tables: {
          table1: [{ id: 1, name: 'Item 1' }],
          table2: [{ id: 2, name: 'Item 2' }],
        },
      },
      checks: {
        validation1: { status: 'passed' },
      },
    }

    const mockInstance = {
      id: 'test-instance-id',
      data: mockInstanceData.data,
      checks: mockInstanceData.checks,
    }

    test('should get instance by ID successfully', async () => {
      const mockResponse = {
        status: 200,
        content: mockInstanceData,
      }
      mockClient.get.mockResolvedValue(mockResponse)
      mockGeneralStore.appConfig.Instance.mockReturnValue(mockInstance)

      const result = await repository.getInstance('test-instance-id')

      expect(mockClient.get).toHaveBeenCalledWith(
        '/instance/test-instance-id/data/',
        {},
        {},
        false,
      )
      // The actual implementation should call the Instance constructor
      expect(result).toBeDefined()
    })

    test('reads the instance of a loaded execution where the frontend config says', async () => {
      mockClient.get.mockResolvedValue({ status: 200, content: mockInstanceData })
      mockGeneralStore.appConfig.Instance.mockReturnValue(mockInstance)

      await repository.getInstance('test-instance-id', {
        path: '/instances/test-instance-id/data/',
        isExternal: true,
      })

      expect(mockClient.get).toHaveBeenCalledWith(
        '/instances/test-instance-id/data/',
        {},
        {},
        true,
      )
    })

    test('should throw error when API returns non-200 status', async () => {
      const mockResponse = {
        status: 404,
        content: { error: 'Instance not found' },
      }
      mockClient.get.mockResolvedValue(mockResponse)

      await expect(repository.getInstance('invalid-id')).rejects.toThrow(
        'Error getting instance',
      )
    })

    test('should handle API call failure', async () => {
      const error = new Error('Network error')
      mockClient.get.mockRejectedValue(error)

      await expect(repository.getInstance('test-instance-id')).rejects.toThrow(
        'Network error',
      )
    })

    test('should handle missing instance data', async () => {
      const mockResponse = {
        status: 200,
        content: {
          id: 'test-instance-id',
          data: null,
          checks: null,
        },
      }
      mockClient.get.mockResolvedValue(mockResponse)
      mockGeneralStore.appConfig.Instance.mockReturnValue(mockInstance)

      const result = await repository.getInstance('test-instance-id')

      expect(mockClient.get).toHaveBeenCalledWith(
        '/instance/test-instance-id/data/',
        {},
        {},
        false,
      )
      expect(result).toBeDefined()
    })
  })

  describe('getInstanceData', () => {
    const dataFilter = {
      param: 'plant',
      title: 'Plant',
      value: 'P2',
      options: [{ value: 'P2', label: 'South' }],
      tables: ['demand'],
    }

    test('reads the instance for the value asked and keeps how it is given in parts', async () => {
      mockClient.get.mockResolvedValue({
        status: 200,
        content: { id: 'g1', data: {}, checks: null, data_filter: dataFilter },
      })
      mockGeneralStore.appConfig.Instance.mockReturnValue({ id: 'g1' })

      const result = await repository.getInstanceData(
        'g1',
        { path: '/instances/g1/data/', isExternal: true },
        { plant: 'P2' },
      )

      expect(mockClient.get).toHaveBeenCalledWith(
        '/instances/g1/data/',
        { plant: 'P2' },
        {},
        true,
      )
      expect(result.dataFilter).toEqual(dataFilter)
      expect(result.instance).toBeDefined()
    })

    test('an instance not given in parts has no data filter', async () => {
      mockClient.get.mockResolvedValue({
        status: 200,
        content: { id: 'i1', data: {}, checks: null },
      })
      mockGeneralStore.appConfig.Instance.mockReturnValue({ id: 'i1' })

      const result = await repository.getInstanceData('i1')

      expect(result.dataFilter).toBeNull()
    })
  })

  describe('launchInstanceDataChecks', () => {
    test('should launch instance data checks successfully', async () => {
      const mockResponse = {
        status: 201,
        content: {
          id: 'check-task-id',
          status: 'running',
          message: 'Data checks launched',
        },
      }
      mockClient.post.mockResolvedValue(mockResponse)

      const result = await repository.launchInstanceDataChecks(
        'test-instance-id',
        'dag_a',
      )

      expect(mockClient.post).toHaveBeenCalledWith(
        '/data-check/instance/test-instance-id/',
        { schema: 'dag_a' },
        {
          'Content-Type': 'application/json',
        },
      )
      expect(result).toEqual(mockResponse.content)
    })

    test('sends the DAG of the instance and the execution config so the checks match the solve', async () => {
      mockClient.post.mockResolvedValue({ status: 201, content: { id: 'x' } })

      await repository.launchInstanceDataChecks('test-instance-id', 'dag_a', {
        horizon_days: 3,
        date: '2026-09-28',
      })

      expect(mockClient.post).toHaveBeenCalledWith(
        '/data-check/instance/test-instance-id/',
        {
          schema: 'dag_a',
          config: { horizon_days: 3, date: '2026-09-28' },
        },
        {
          'Content-Type': 'application/json',
        },
      )
    })

    test('sends only the DAG when there is no config to send', async () => {
      mockClient.post.mockResolvedValue({ status: 201, content: { id: 'x' } })

      await repository.launchInstanceDataChecks('test-instance-id', 'dag_a', {})

      expect(mockClient.post).toHaveBeenCalledWith(
        '/data-check/instance/test-instance-id/',
        { schema: 'dag_a' },
        {
          'Content-Type': 'application/json',
        },
      )
    })

    test('should throw error when API returns non-201 status', async () => {
      const mockResponse = {
        status: 400,
        content: {
          message: 'Invalid instance ID',
        },
      }
      mockClient.post.mockResolvedValue(mockResponse)

      await expect(
        repository.launchInstanceDataChecks('invalid-id', 'dag_a'),
      ).rejects.toThrow('Invalid instance ID')
    })

    test('should throw error with unknown error message for non-201 status', async () => {
      const mockResponse = {
        status: 500,
        content: {},
      }
      mockClient.post.mockResolvedValue(mockResponse)

      await expect(
        repository.launchInstanceDataChecks('test-instance-id', 'dag_a'),
      ).rejects.toThrow('Error launching instance data checks: Status 500')
    })

    test('should handle API call failure', async () => {
      const error = new Error('Network error')
      mockClient.post.mockRejectedValue(error)

      await expect(
        repository.launchInstanceDataChecks('test-instance-id', 'dag_a'),
      ).rejects.toThrow('Network error')
    })
  })

  describe('deleteInstance', () => {
    test('asks Cornflow to delete the instance and says it is gone', async () => {
      mockClient.remove.mockResolvedValue({ status: 200, content: { message: 'deleted' } })

      await expect(repository.deleteInstance('abc')).resolves.toBe(true)
      expect(mockClient.remove).toHaveBeenCalledWith('/instance/abc/', {}, false, undefined, true)
    })

    test('says it was not deleted when Cornflow refuses', async () => {
      mockClient.remove.mockResolvedValue({ status: 404, content: { error: 'not found' } })

      await expect(repository.deleteInstance('abc')).resolves.toBe(false)
    })
  })

  describe('createInstance', () => {
    const mockInstanceData = {
      name: 'Test Instance',
      instance: {
        data: {
          tables: {
            table1: [{ id: 1, name: 'Item 1' }],
          },
        },
      },
    }

    test('should create instance successfully', async () => {
      const mockResponse = {
        status: 201,
        content: {
          id: 'new-instance-id',
          name: 'Test Instance',
          data: mockInstanceData.instance.data,
        },
      }
      mockClient.post.mockResolvedValue(mockResponse)

      const result = await repository.createInstance(mockInstanceData)

      expect(mockClient.post).toHaveBeenCalledWith(
        '/instance/',
        {
          data: mockInstanceData.instance.data,
          name: mockInstanceData.name,
          schema: mockGeneralStore.getSchemaName,
        },
        {
          'Content-Type': 'application/json',
        },
      )
      expect(result).toEqual(mockResponse.content)
    })

    test('throws the error the backend gives when the instance cannot be created', async () => {
      mockClient.post.mockResolvedValue({ status: 400, content: { error: 'Invalid data' } })

      await expect(repository.createInstance(mockInstanceData)).rejects.toThrow('Invalid data')
    })

    test('throws a generic error when the backend gives no reason', async () => {
      mockClient.post.mockResolvedValue({ status: 500, content: null })

      await expect(repository.createInstance(mockInstanceData)).rejects.toThrow(
        'Error creating instance',
      )
    })

    test('should handle API call failure', async () => {
      const error = new Error('Network error')
      mockClient.post.mockRejectedValue(error)

      await expect(repository.createInstance(mockInstanceData)).rejects.toThrow(
        'Network error',
      )
    })

    test('should not send frontend-generated row ids', async () => {
      mockSchemaConfig.instanceSchema = {
        properties: {
          products: { type: 'array', items: { properties: { name: {} } } },
          stations: {
            type: 'array',
            items: { properties: { id: {}, name: {} } },
          },
        },
      }
      mockClient.post.mockResolvedValue({ status: 201, content: { id: 'i1' } })
      const rows = [{ id: 'products_0_1a2b3c4d5e6f', name: 'A' }]

      try {
        await repository.createInstance({
          name: 'Test Instance',
          instance: {
            data: { products: rows, stations: [{ id: 3, name: 'S' }] },
          },
        })
      } finally {
        mockSchemaConfig.instanceSchema = {}
      }

      expect(mockClient.post.mock.calls[0][1].data).toEqual({
        products: [{ name: 'A' }],
        stations: [{ id: 3, name: 'S' }],
      })
      // The UI keeps its row ids for edit tracking
      expect(rows[0].id).toBe('products_0_1a2b3c4d5e6f')
    })

    test('should handle missing instance data', async () => {
      const mockDataWithoutInstance = {
        name: 'Test Instance',
        instance: {},
      }
      const mockResponse = {
        status: 201,
        content: { id: 'new-instance-id' },
      }
      mockClient.post.mockResolvedValue(mockResponse)

      const result = await repository.createInstance(mockDataWithoutInstance)

      expect(mockClient.post).toHaveBeenCalledWith(
        '/instance/',
        {
          data: undefined,
          name: 'Test Instance',
          schema: mockGeneralStore.getSchemaName,
        },
        {
          'Content-Type': 'application/json',
        },
      )
    })

    test('should handle empty instance name', async () => {
      const mockDataWithoutName = {
        name: '',
        instance: {
          data: mockInstanceData.instance.data,
        },
      }
      const mockResponse = {
        status: 201,
        content: { id: 'new-instance-id' },
      }
      mockClient.post.mockResolvedValue(mockResponse)

      const result = await repository.createInstance(mockDataWithoutName)

      expect(mockClient.post).toHaveBeenCalledWith(
        '/instance/',
        {
          data: mockInstanceData.instance.data,
          name: '',
          schema: mockGeneralStore.getSchemaName,
        },
        {
          'Content-Type': 'application/json',
        },
      )
    })
  })
})
