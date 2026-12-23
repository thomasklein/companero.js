import { runlifecycle, getcomponentparams } from './utils.js'
import {
  attributeComponentParam,
  attributeComponentNames,
  propertyBusCompontentInstances
} from './config.js'

function _initComponent(
  {
    $node, ComponentConstructor, done, doneParams,
    shared, componentName, resolve
  }
) {
  const componentParams = getcomponentparams({ $node, attributeComponentParam, componentName })
  const instance = new ComponentConstructor({ $node, componentName, componentParams })

  if (!shared[propertyBusCompontentInstances][componentName]) {
    shared[propertyBusCompontentInstances][componentName] = []
  }

  shared[propertyBusCompontentInstances][componentName].push({ $node, instance })

  resolve(componentName)
  if (done) {
    done(Object.assign({ instance }, doneParams))
  }
}

/**
 * @param {import('../../lib/companero').LifecycleConfig} config
 * @returns {import('../../lib/companero').LifecycleMethod}
 */
export default function lifecycleInit(config) {
  const { shared, componentsRegister } = config
  
  shared[propertyBusCompontentInstances] = {}

  return ({
    asyncronous,
    context,
    onerror = (error) => { throw new Error(error) }
  }) => runlifecycle({
    asyncronous,
    attributeComponentNames,
    componentsRegister,
    context,
    lifecycleName: `init`,
    lifecycleCallback: _initComponent,
    onerror,
    shared
  })
}
